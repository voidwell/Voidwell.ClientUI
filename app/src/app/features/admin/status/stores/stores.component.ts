import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { MatIcon } from '@angular/material/icon';
import { Sort } from '@angular/material/sort';
import { DeadlockStoreRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { LastStoreUpdate, PlatformStoreUpdate } from '@core/api/models/ps2/admin.model';
import { Ps2Platform } from '@core/api/models/ps2/common.model';
import { StoreRepository } from '@core/api/ps2/store.repository';
import { LoaderComponent } from '@shared/ui/loader/loader.component';
import { ErrorCardComponent } from '@shared/ui/error-card/error-card.component';
import { PlatformSectionComponent } from '@shared/ui/platform-section/platform-section.component';
import { groupByPlatform } from '@shared/utils/platforms';
import { DEADLOCK_SECTION } from '../deadlock-section';
import { StoreTableComponent } from './store-table/store-table.component';

type StoreRefresh = (storeName: string) => Observable<LastStoreUpdate>;

/** The most stores a list holds before it is given a filter box. */
export const STORES_FILTER_FROM = 10;

/** The reference-data stores of the PlanetSide instances and of Deadlock. The two load apart, so one shows when the other is down. */
@Component({
    templateUrl: './stores.component.html',
    styleUrls: ['./stores.component.css'],
    imports: [LoaderComponent, ErrorCardComponent, PlatformSectionComponent, StoreTableComponent, MatIcon]
})

export class StoresComponent {
    private storeRepository = inject(StoreRepository);
    private deadlockRepository = inject(DeadlockStoreRepository);

    readonly filterFrom = STORES_FILTER_FROM;
    readonly filter = signal('');
    readonly sort = signal<Sort>({ active: 'storeName', direction: 'asc' });

    readonly isLoading = signal(true);
    readonly hasError = signal(false);
    private readonly stores = signal<PlatformStoreUpdate[]>([]);

    readonly deadlockSection = DEADLOCK_SECTION;
    readonly deadlockLoading = signal(true);
    readonly deadlockError = signal(false);
    private readonly deadlockStores = signal<LastStoreUpdate[]>([]);

    readonly total = computed(() => this.stores().length + this.deadlockStores().length);

    /** The stores matching the filter by name, platform or game. */
    readonly groups = computed(() => groupByPlatform(this.stores().filter(store => this.matches(store, store.platform))));
    readonly matchingDeadlock = computed(() => this.deadlockStores().filter(store => this.matches(store, 'deadlock')));
    readonly noneMatch = computed(() => this.total() > 0 && !this.groups().length && !this.matchingDeadlock().length);

    readonly platformRefresh: Record<Ps2Platform, StoreRefresh> = {
        pc: name => this.storeRepository.forceUpdate(name, 'pc'),
        ps4us: name => this.storeRepository.forceUpdate(name, 'ps4us'),
        ps4eu: name => this.storeRepository.forceUpdate(name, 'ps4eu')
    };
    readonly deadlockRefresh: StoreRefresh = name => this.deadlockRepository.forceUpdate(name);

    constructor() {
        this.storeRepository.getUpdateLog()
            .pipe(finalize(() => this.isLoading.set(false)))
            .subscribe({
                next: stores => this.stores.set(stores),
                error: () => this.hasError.set(true)
            });

        this.deadlockRepository.getUpdateLog()
            .pipe(finalize(() => this.deadlockLoading.set(false)))
            .subscribe({
                next: stores => this.deadlockStores.set(stores),
                error: () => this.deadlockError.set(true)
            });
    }

    onStoreChange(platform: Ps2Platform, changed: LastStoreUpdate) {
        this.stores.update(stores => stores.map(store =>
            store.platform === platform && store.storeName === changed.storeName ? { ...changed, platform } : store));
    }

    onDeadlockChange(changed: LastStoreUpdate) {
        this.deadlockStores.update(stores => stores.map(store => store.storeName === changed.storeName ? changed : store));
    }

    private matches(store: LastStoreUpdate, source: string): boolean {
        const fields = [(store.storeName ?? '').toLowerCase(), source];
        return this.filter().toLowerCase().split(' ').every(word => fields.some(field => field.includes(word)));
    }
}
