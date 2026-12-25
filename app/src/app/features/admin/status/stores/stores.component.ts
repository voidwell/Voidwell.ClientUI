import { Component, Signal, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { MatIcon } from '@angular/material/icon';
import { Sort } from '@angular/material/sort';
import { DeadlockStoreRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { LastStoreUpdate } from '@core/api/models/ps2/admin.model';
import { StoreRepository } from '@core/api/ps2/store.repository';
import { PLATFORMS } from '@core/platform/platforms';
import { StatusSectionComponent } from '../status-section/status-section.component';
import { DEADLOCK_INFO, StatusSource } from '../status-source';
import { StoreTableComponent } from './store-table/store-table.component';

type StoreRefresh = (storeName: string) => Observable<LastStoreUpdate>;
type StoreSource = StatusSource<LastStoreUpdate> & {
    refresh: StoreRefresh;
    /** The stores matching the filter by name, platform or game. */
    matching: Signal<LastStoreUpdate[]>;
};

/** The most stores a list holds before it is given a filter box. */
export const STORES_FILTER_FROM = 10;

/** The reference-data stores of each PlanetSide instance and of Deadlock. */
@Component({
    templateUrl: './stores.component.html',
    styleUrls: ['./stores.component.css'],
    imports: [StatusSectionComponent, StoreTableComponent, MatIcon]
})

export class StoresComponent {
    private storeRepository = inject(StoreRepository);
    private deadlockRepository = inject(DeadlockStoreRepository);

    readonly filterFrom = STORES_FILTER_FROM;
    readonly filter = signal('');
    readonly sort = signal<Sort>({ active: 'storeName', direction: 'asc' });

    readonly sources: StoreSource[] = [
        ...PLATFORMS.map(platform => this.createSource(
            new StatusSource(platform, () => this.storeRepository.getUpdateLog(platform.id)),
            name => this.storeRepository.forceUpdate(name, platform.id))),
        this.createSource(
            new StatusSource(DEADLOCK_INFO, () => this.deadlockRepository.getUpdateLog()),
            name => this.deadlockRepository.forceUpdate(name))
    ];

    readonly total = computed(() => this.sources.reduce((total, source) => total + source.items().length, 0));
    readonly noneMatch = computed(() => this.total() > 0 && this.sources.every(source => !source.matching().length));

    onStoreChange(source: StoreSource, changed: LastStoreUpdate) {
        source.items.update(stores => stores.map(store => store.storeName === changed.storeName ? changed : store));
    }

    private createSource(source: StatusSource<LastStoreUpdate>, refresh: StoreRefresh): StoreSource {
        const matching = computed(() => source.items().filter(store => this.matches(store, source.info.id)));
        return Object.assign(source, { refresh, matching });
    }

    private matches(store: LastStoreUpdate, source: string): boolean {
        const fields = [(store.storeName ?? '').toLowerCase(), source];
        return this.filter().toLowerCase().split(' ').every(word => fields.some(field => field.includes(word)));
    }
}
