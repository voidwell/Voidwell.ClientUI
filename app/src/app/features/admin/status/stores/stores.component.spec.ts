import { TestBed } from '@angular/core/testing';
import { TimeoutError, of, throwError } from 'rxjs';
import { DeadlockStoreRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { LastStoreUpdate } from '@core/api/models/ps2/admin.model';
import { Ps2Platform } from '@core/api/models/ps2/common.model';
import { StoreRepository } from '@core/api/ps2/store.repository';
import { StoresComponent } from './stores.component';

type PlatformStore = LastStoreUpdate & { platform: Ps2Platform };
const store = (platform: Ps2Platform, storeName: string, updateInterval: string, lastUpdated?: string): PlatformStore =>
    ({ platform, storeName, updateInterval, lastUpdated });
const STORES = [
    store('pc', 'Vehicle', '1.00:00:00', '2026-10-25T04:00:00Z'),
    store('pc', 'Item', '06:00:00', '2026-10-26T10:00:00Z'),
    store('pc', 'Weapon stats', '00:30:00'),
    store('ps4us', 'Item', '1.00:00:00', '2026-10-25T04:00:00Z')
];

function create(repository: Partial<StoreRepository> = {}, stores = STORES, deadlock: Partial<DeadlockStoreRepository> = {}) {
    TestBed.configureTestingModule({
        providers: [
            { provide: StoreRepository, useValue: { getUpdateLog: (platform: Ps2Platform) => of(stores.filter(s => s.platform === platform)), forceUpdate: vi.fn(), ...repository } },
            { provide: DeadlockStoreRepository, useValue: { getUpdateLog: () => of([]), forceUpdate: vi.fn(), ...deadlock } }
        ]
    });
    const fixture = TestBed.createComponent(StoresComponent);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
}

const sections = (el: HTMLElement) => [...el.querySelectorAll('vw-platform-section')];
const names = (section: Element) => [...section.querySelectorAll('tbody tr:not(.stat-detail)')].map(row => row.querySelector('td')?.textContent?.trim());
const cells = (row: Element) => [...row.querySelectorAll('td')].slice(1, 3).map(td => td.textContent?.trim());

describe('StoresComponent', () => {
    it('lists the stores of each platform in its own collapsible section, sorted by name, with the interval in words', () => {
        const { el } = create();

        expect(sections(el).map(section => section.querySelector('.platform-section-count')?.textContent?.trim())).toEqual(['3', '1']);
        expect(names(sections(el)[0])).toEqual(['Item', 'Vehicle', 'Weapon stats']);
        expect(cells(sections(el)[0].querySelectorAll('tbody tr')[0])[0]).toBe('6 hours');
        expect(cells(sections(el)[0].querySelectorAll('tbody tr')[1])[0]).toBe('1 day');
    });

    it('shows a dash for a store that has never updated, and sorts it last', () => {
        const { fixture, el } = create();
        const [pc] = sections(el);

        expect(cells(pc.querySelectorAll('tbody tr')[2])[1]).toBe('—');

        (pc.querySelector('th[mat-sort-header="lastUpdated"]') as HTMLElement).click();
        fixture.detectChanges();
        expect(names(sections(el)[0])).toEqual(['Item', 'Vehicle', 'Weapon stats']);
    });

    it('sorts every platform by the interval', () => {
        const { fixture, el } = create();

        (el.querySelector('th[mat-sort-header="updateInterval"]') as HTMLElement).click();
        fixture.detectChanges();

        expect(names(sections(el)[0])).toEqual(['Weapon stats', 'Item', 'Vehicle']);
    });

    it('only offers a filter for a long list, and filters by name or platform', () => {
        expect(create().el.querySelector('.stat-search')).toBeNull();
        TestBed.resetTestingModule();

        const many = Array.from({ length: 12 }, (_, i) => store(i < 6 ? 'pc' : 'ps4eu', `Store ${i}`, '01:00:00'));
        const { fixture, el } = create({}, many);
        const input = el.querySelector('.stat-search input') as HTMLInputElement;

        input.value = 'store 1';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(sections(el).map(names)).toEqual([['Store 1'], ['Store 10', 'Store 11']]);

        input.value = 'nothing';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(el.textContent).toContain('No stores match.');
    });

    it('refreshes a store and shows its new update time', () => {
        const forceUpdate = vi.fn(() => of({ storeName: 'Weapon stats', updateInterval: '00:30:00', lastUpdated: '2026-10-26T12:00:00Z' }));
        const { fixture, el } = create({ forceUpdate } as unknown as Partial<StoreRepository>);
        const row = sections(el)[0].querySelectorAll('tbody tr')[2];

        (row.querySelector('button.stat-ghost') as HTMLElement).click();
        fixture.detectChanges();

        expect(forceUpdate).toHaveBeenCalledWith('Weapon stats', 'pc');
        expect(cells(sections(el)[0].querySelectorAll('tbody tr')[2])[1]).toContain('Oct 26, 2026');
    });

    it('says which platform did not respond next to the ones that did', () => {
        const { el } = create({ getUpdateLog: platform => platform === 'ps4eu' ? throwError(() => new TimeoutError()) : of([STORES[1]]) });

        expect(sections(el).map(names)).toEqual([['Item'], ['Item'], []]);
        expect(sections(el)[2].querySelector('[role="alert"]')?.textContent).toContain("PS4-EU didn't respond.");
    });

    it('says why a store could not be refreshed, and offers the button again', () => {
        const { fixture, el } = create({ forceUpdate: () => throwError(() => new Error('timed out')) });
        const button = el.querySelector('button.stat-ghost') as HTMLButtonElement;

        button.click();
        fixture.detectChanges();

        expect(el.querySelector('vw-error-message')?.textContent).toContain('Item: timed out');
        expect(button.disabled).toBe(false);
    });

    describe('Deadlock', () => {
        const DEADLOCK = [
            { storeName: 'HeroStore', updateInterval: '7.00:00:00', lastUpdated: '2026-12-20T04:00:00Z' },
            { storeName: 'PatchStore', updateInterval: '1.00:00:00' }
        ];

        it('lists its stores in a section after the platforms, and refreshes them through its own API', () => {
            const ps2Update = vi.fn();
            const forceUpdate = vi.fn(() => of({ ...DEADLOCK[1], lastUpdated: '2026-12-24T12:00:00Z' }));
            const { fixture, el } = create({ forceUpdate: ps2Update }, STORES, { getUpdateLog: () => of(DEADLOCK), forceUpdate });
            const section = sections(el)[2];

            expect(section.querySelector('.platform-section-name')?.textContent).toBe('Deadlock');
            expect(names(section)).toEqual(['HeroStore', 'PatchStore']);

            (section.querySelectorAll('button.stat-ghost')[1] as HTMLElement).click();
            fixture.detectChanges();

            expect(forceUpdate).toHaveBeenCalledWith('PatchStore');
            expect(ps2Update).not.toHaveBeenCalled();
            expect(cells(section.querySelectorAll('tbody tr')[1])[1]).toContain('Dec 24, 2026');
        });

        it('shows when the PlanetSide stores fail to load, and the other way around', () => {
            const failing = { getUpdateLog: () => throwError(() => new Error('nope')) };

            const first = create(failing, STORES, { getUpdateLog: () => of(DEADLOCK) }).el;
            expect(names(sections(first)[3])).toEqual(['HeroStore', 'PatchStore']);
            TestBed.resetTestingModule();

            const second = create({}, STORES, failing).el;
            expect(sections(second)).toHaveLength(3);
            expect(sections(second)[2].querySelector('[role="alert"]')?.textContent).toContain('Deadlock returned an error.');
        });

        it('is found by the filter by its name', () => {
            const many = Array.from({ length: 12 }, (_, i) => store('pc', `Store ${i}`, '01:00:00'));
            const { fixture, el } = create({}, many, { getUpdateLog: () => of(DEADLOCK) });
            const input = el.querySelector('.stat-search input') as HTMLInputElement;

            input.value = 'deadlock';
            input.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(sections(el).map(names)).toEqual([['HeroStore', 'PatchStore']]);
        });
    });
});
