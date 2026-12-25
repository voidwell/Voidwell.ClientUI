import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { of, throwError } from 'rxjs';
import { DeadlockRollupRepository, DeadlockServicesRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { RollupUpdaterDetails } from '@core/api/models/deadlock/deadlock.model';
import { ServiceState } from '@core/api/models/ps2/admin.model';
import { PROGRESS_INTERVAL_MS, RollupRebuildComponent } from './rollup-rebuild.component';

const RUNNING = 'Rebuilding 2026-12-01 to 2026-12-24: starting';
const updater = (details: RollupUpdaterDetails = {}): ServiceState => ({ name: 'RollupUpdater', isEnabled: true, details });

function create({ service = updater(), rebuild = vi.fn(() => of({ from: '', to: '' })), getStatus = vi.fn(() => of(updater({ rebuild: RUNNING }))) }: {
    service?: ServiceState; rebuild?: ReturnType<typeof vi.fn>; getStatus?: ReturnType<typeof vi.fn>;
} = {}) {
    TestBed.configureTestingModule({
        providers: [
            provideNativeDateAdapter(),
            { provide: DeadlockRollupRepository, useValue: { rebuild } },
            { provide: DeadlockServicesRepository, useValue: { getStatus } }
        ]
    });
    const fixture = TestBed.createComponent(RollupRebuildComponent);
    fixture.componentRef.setInput('service', service);
    // Stands in for the parent, which hands the new state back
    fixture.componentInstance.serviceChange.subscribe(state => fixture.componentRef.setInput('service', state));
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement, rebuild, getStatus };
}

const button = (el: HTMLElement) => el.querySelector('button[type="submit"]') as HTMLButtonElement;
const type = (fixture: ComponentFixture<unknown>, index: number, text: string) => {
    const input = (fixture.nativeElement as HTMLElement).querySelectorAll('input')[index];
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
};
const submit = (fixture: ComponentFixture<unknown>) => {
    button(fixture.nativeElement).click();
    fixture.detectChanges();
};

describe('RollupRebuildComponent', () => {
    let confirmSpy: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        confirmSpy = vi.fn(() => true);
        vi.stubGlobal('confirm', confirmSpy);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('rebuilds the days picked, then shows the progress and holds the button', () => {
        const { fixture, el, rebuild } = create();

        type(fixture, 0, '12/1/2026');
        type(fixture, 1, '12/24/2026');
        submit(fixture);

        expect(confirmSpy.mock.calls[0][0]).toContain('2026-12-01 to 2026-12-24');
        expect(rebuild).toHaveBeenCalledWith('2026-12-01', '2026-12-24');
        expect(el.querySelector('.progress')?.textContent).toBe(RUNNING);
        expect(button(el).disabled).toBe(true);
    });

    it('rebuilds every day without dates, but only once confirmed', () => {
        const { fixture, rebuild } = create();

        confirmSpy.mockReturnValue(false);
        submit(fixture);
        expect(confirmSpy.mock.calls[0][0]).toContain('every day with matches');
        expect(rebuild).not.toHaveBeenCalled();

        confirmSpy.mockReturnValue(true);
        submit(fixture);
        expect(rebuild).toHaveBeenCalledWith(null, null);
    });

    it('refuses text that is no date, and days in the wrong order', () => {
        const { fixture, el } = create();

        type(fixture, 0, 'soon');
        expect(button(el).disabled).toBe(true);
        expect(el.textContent).toContain('Enter a valid date');

        type(fixture, 0, '12/24/2026');
        type(fixture, 1, '12/1/2026');
        expect(button(el).disabled).toBe(true);
        expect(el.textContent).toContain('must not be after');

        type(fixture, 1, '');
        expect(button(el).disabled).toBe(false);
    });

    it('follows a rebuild that was already running until it is done', () => {
        vi.useFakeTimers();
        const getStatus = vi.fn(() => of(updater({ rebuild: 'Rebuilt 2026-12-01 to 2026-12-24' })));
        const { fixture, el } = create({ service: updater({ rebuild: RUNNING }), getStatus });
        expect(button(el).disabled).toBe(true);

        vi.advanceTimersByTime(PROGRESS_INTERVAL_MS);
        fixture.detectChanges();
        expect(el.querySelector('.progress')?.textContent).toBe('Rebuilt 2026-12-01 to 2026-12-24');
        expect(button(el).disabled).toBe(false);

        vi.advanceTimersByTime(PROGRESS_INTERVAL_MS * 3);
        expect(getStatus).toHaveBeenCalledTimes(1);
    });

    it('stops reading the progress when the page is left', () => {
        vi.useFakeTimers();
        const { fixture, getStatus } = create({ service: updater({ rebuild: RUNNING }) });

        fixture.destroy();
        vi.advanceTimersByTime(PROGRESS_INTERVAL_MS * 3);

        expect(getStatus).not.toHaveBeenCalled();
    });

    it('says why the server refused, and why a rebuild failed', () => {
        const rebuild = vi.fn(() => throwError(() => new HttpErrorResponse({ status: 409, error: 'A rollup job is already running.' })));
        const { fixture, el } = create({ rebuild });
        submit(fixture);
        expect(el.querySelector('vw-error-message')?.textContent).toContain('A rollup job is already running.');
        expect(button(el).disabled).toBe(false);
        TestBed.resetTestingModule();

        const failed = create({ service: updater({ rebuild: 'Rebuild of 2026-12-01 to 2026-12-24 failed', lastError: 'Out of disk space' }) }).el;
        expect(failed.querySelector('vw-error-message')?.textContent).toContain('Out of disk space');
    });

    it('leaves the error of an hourly update to the service details', () => {
        const { el } = create({ service: updater({ lastError: 'Connection lost' }) });

        expect(el.textContent).not.toContain('Connection lost');
    });
});
