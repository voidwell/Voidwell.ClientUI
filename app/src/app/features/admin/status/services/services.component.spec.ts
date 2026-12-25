import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { Subject, TimeoutError, of, throwError } from 'rxjs';
import { DeadlockRollupRepository, DeadlockServicesRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { ServiceState } from '@core/api/models/ps2/admin.model';
import { Ps2Platform } from '@core/api/models/ps2/common.model';
import { ServicesRepository } from '@core/api/ps2/services.repository';
import { ServicesComponent } from './services.component';

const service = (name: string, isEnabled: boolean, details?: unknown): ServiceState => ({ name, isEnabled, details });
const SERVICES: Record<Ps2Platform, ServiceState[]> = {
    pc: [service('Event stream', true, { connected: true }), service('World monitor', false)],
    ps4us: [service('Event stream', true)],
    ps4eu: []
};

function create(repository: Partial<ServicesRepository> = {}, deadlock: Partial<DeadlockServicesRepository> = {}) {
    TestBed.configureTestingModule({
        providers: [
            provideNativeDateAdapter(),
            { provide: ServicesRepository, useValue: { getStatuses: (platform: Ps2Platform) => of(SERVICES[platform]), enable: vi.fn(), disable: vi.fn(), ...repository } },
            { provide: DeadlockServicesRepository, useValue: { getStatuses: () => of([]), enable: vi.fn(), disable: vi.fn(), ...deadlock } },
            { provide: DeadlockRollupRepository, useValue: { rebuild: vi.fn() } }
        ]
    });
    const fixture = TestBed.createComponent(ServicesComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
}

const sections = (el: HTMLElement) => [...el.querySelectorAll('vw-platform-section')];
const names = (section: Element) => [...section.querySelectorAll('.service .name')].map(n => n.textContent?.trim());

describe('ServicesComponent', () => {
    it('lists the services of each platform in its own collapsible section, with a count', () => {
        const { el } = create();

        expect(sections(el).map(section => section.querySelector('.platform-section-name')?.textContent?.trim())).toEqual(['PC', 'PS4-US']);
        expect(sections(el).map(section => section.querySelector('.platform-section-count')?.textContent?.trim())).toEqual(['2', '1']);
        expect(names(sections(el)[0])).toEqual(['Event stream', 'World monitor']);
        expect(el.querySelectorAll('mat-card')).toHaveLength(2);
    });

    it('collapses a platform from its header', () => {
        const { fixture, el } = create();
        const [first] = sections(el);

        (first.querySelector('.platform-section-header') as HTMLElement).click();
        fixture.detectChanges();

        expect(first.querySelector('.platform-section-content')?.hasAttribute('hidden')).toBe(true);
        expect(sections(el)[1].querySelector('.platform-section-content')?.hasAttribute('hidden')).toBe(false);
    });

    it('opens the details of a service that has some', () => {
        const { fixture, el } = create();

        expect(el.querySelectorAll('.stat-ghost')).toHaveLength(1);
        expect(el.querySelector('pre.details')).toBeNull();

        (el.querySelector('.stat-ghost') as HTMLElement).click();
        fixture.detectChanges();

        expect(el.querySelector('pre.details')?.textContent).toContain('"connected": true');
    });

    it('turns a service on from its switch, and keeps what the server answers', () => {
        const enable = vi.fn(() => of({ isEnabled: true, name: 'World monitor' }));
        const { fixture, el } = create({ enable } as unknown as Partial<ServicesRepository>);

        const toggle = sections(el)[0].querySelectorAll('mat-slide-toggle button')[1] as HTMLElement;
        expect(toggle.getAttribute('aria-checked')).toBe('false');

        toggle.click();
        fixture.detectChanges();

        expect(enable).toHaveBeenCalledWith('World monitor', 'pc');
        expect(toggle.getAttribute('aria-checked')).toBe('true');
    });

    it('shows who locks a locked service and keeps its switch off limits', () => {
        const locked = { ...service('World monitor', false), isLocked: true, lockedBy: 'environment variables' };
        const { el } = create({ getStatuses: () => of([service('Event stream', true), locked]) });

        const rows = [...sections(el)[0].querySelectorAll('li')];
        expect(rows[0].querySelector('.lock')).toBeNull();
        expect(rows[1].querySelector('.lock')?.textContent?.trim()).toBe('Set by environment variables');

        const toggles = [...el.querySelectorAll('mat-slide-toggle button')] as HTMLButtonElement[];
        expect(toggles[0].disabled).toBe(false);
        expect(toggles[1].disabled).toBe(true);
        expect(toggles[1].getAttribute('aria-describedby')).toBe(rows[1].querySelector('.lock')?.id);
    });

    it('marks a service locked when the server refuses the change', () => {
        const enable = vi.fn(() => throwError(() => new HttpErrorResponse({
            status: 409,
            error: { message: "'World monitor' is locked because it is set by appsettings.json.", lockedBy: 'appsettings.json' }
        })));
        const { fixture, el } = create({ enable } as unknown as Partial<ServicesRepository>);

        const toggle = sections(el)[0].querySelectorAll('mat-slide-toggle button')[1] as HTMLButtonElement;
        toggle.click();
        fixture.detectChanges();

        const row = sections(el)[0].querySelectorAll('li')[1];
        expect(toggle.getAttribute('aria-checked')).toBe('false');
        expect(toggle.disabled).toBe(true);
        expect(row.querySelector('.lock')?.textContent?.trim()).toBe('Set by appsettings.json');
        expect(row.querySelector('vw-error-message')?.textContent).toContain('is locked because it is set by appsettings.json');
    });

    it('shows each platform as it answers, without waiting for a slow one', () => {
        const slow = new Subject<ServiceState[]>();
        const { fixture, el } = create({ getStatuses: platform => platform === 'ps4eu' ? slow : of(SERVICES[platform]) });

        expect(sections(el).map(names)).toEqual([['Event stream', 'World monitor'], ['Event stream'], []]);
        expect(sections(el)[2].querySelector('.platform-section-name')?.textContent).toBe('PS4-EU');

        slow.next([service('World monitor', true)]);
        fixture.detectChanges();
        expect(names(sections(el)[2])).toEqual(['World monitor']);
    });

    it('says which platform did not respond, and loads only that one again', () => {
        let isDown = true;
        const getStatuses = vi.fn((platform: Ps2Platform) => platform === 'ps4us' && isDown ? throwError(() => new TimeoutError()) : of(SERVICES[platform]));
        const { fixture, el } = create({ getStatuses });
        const section = sections(el)[1];

        expect(names(sections(el)[0])).toEqual(['Event stream', 'World monitor']);
        expect(section.querySelector('[role="alert"]')?.textContent).toContain("PS4-US didn't respond.");

        isDown = false;
        getStatuses.mockClear();
        (section.querySelector('[role="alert"] button') as HTMLElement).click();
        fixture.detectChanges();

        expect(getStatuses.mock.calls).toEqual([['ps4us']]);
        expect(section.querySelector('[role="alert"]')).toBeNull();
        expect(names(section)).toEqual(['Event stream']);
    });

    it('tells an error answer from no answer', () => {
        const { el } = create({ getStatuses: () => throwError(() => new HttpErrorResponse({ status: 500 })) });

        expect(sections(el)[0].querySelector('[role="alert"]')?.textContent).toContain('PC returned an error.');
    });

    describe('Deadlock', () => {
        const DEADLOCK = [{ name: 'MatchUpdater', isEnabled: false }, { name: 'RollupUpdater', isEnabled: true }];

        it('lists its services in a section after the platforms, and switches them through its own API', () => {
            const ps2Enable = vi.fn();
            const enable = vi.fn(() => of({ name: 'MatchUpdater', isEnabled: true }));
            const { fixture, el } = create({ enable: ps2Enable }, { getStatuses: () => of(DEADLOCK), enable });
            const section = sections(el)[2];

            expect(section.querySelector('.platform-section-name')?.textContent).toBe('Deadlock');
            expect(names(section)).toEqual(['MatchUpdater', 'RollupUpdater']);

            const toggle = section.querySelector('mat-slide-toggle button') as HTMLElement;
            toggle.click();
            fixture.detectChanges();

            expect(enable).toHaveBeenCalledWith('MatchUpdater');
            expect(ps2Enable).not.toHaveBeenCalled();
            expect(toggle.getAttribute('aria-checked')).toBe('true');
        });

        it('offers a rollup rebuild only when the API has the service that runs it', () => {
            expect(create({}, { getStatuses: () => of(DEADLOCK) }).el.querySelector('vw-rollup-rebuild')).not.toBeNull();
            TestBed.resetTestingModule();

            expect(create({}, { getStatuses: () => of([DEADLOCK[0]]) }).el.querySelector('vw-rollup-rebuild')).toBeNull();
        });

        it('shows when the PlanetSide services fail to load, and the other way around', () => {
            const first = create({ getStatuses: () => throwError(() => new Error('nope')) }, { getStatuses: () => of(DEADLOCK) }).el;
            expect(names(sections(first)[3])).toEqual(['MatchUpdater', 'RollupUpdater']);
            TestBed.resetTestingModule();

            const second = create({}, { getStatuses: () => throwError(() => new Error('nope')) }).el;
            expect(sections(second)).toHaveLength(3);
            expect(sections(second)[2].querySelector('[role="alert"]')?.textContent).toContain('Deadlock returned an error.');
        });
    });
});
