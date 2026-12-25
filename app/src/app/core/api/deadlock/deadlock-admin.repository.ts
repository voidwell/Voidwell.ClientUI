import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../api-client';
import { DEADLOCK_API_URL } from '../api-routes';
import { RollupRebuildRange } from '../models/deadlock/deadlock.model';
import { LastStoreUpdate, ServiceState } from '../models/ps2/admin.model';

/** Voidwell.Deadlock `ServicesController` (`deadlock/services`). Administrator only. */
@Injectable({ providedIn: 'root' })
export class DeadlockServicesRepository {
    private api = inject(ApiClient);
    private readonly url = `${DEADLOCK_API_URL}/services`;

    getStatuses(): Observable<ServiceState[]> {
        return this.api.get<ServiceState[]>(`${this.url}/status`, { auth: true });
    }

    getStatus(serviceName: string): Observable<ServiceState> {
        return this.api.get<ServiceState>(`${this.url}/${serviceName}/status`, { auth: true });
    }

    enable(serviceName: string): Observable<ServiceState> {
        return this.api.post<ServiceState>(`${this.url}/${serviceName}/enable`, null, { auth: true });
    }

    disable(serviceName: string): Observable<ServiceState> {
        return this.api.post<ServiceState>(`${this.url}/${serviceName}/disable`, null, { auth: true });
    }
}

/** Voidwell.Deadlock `StoreController` (`deadlock/store`). Administrator only. */
@Injectable({ providedIn: 'root' })
export class DeadlockStoreRepository {
    private api = inject(ApiClient);
    private readonly url = `${DEADLOCK_API_URL}/store`;

    getUpdateLog(): Observable<LastStoreUpdate[]> {
        return this.api.get<LastStoreUpdate[]>(`${this.url}/updatelog`, { auth: true });
    }

    forceUpdate(storeName: string): Observable<LastStoreUpdate> {
        return this.api.post<LastStoreUpdate>(`${this.url}/update/${storeName}`, null, { auth: true });
    }
}

/** Voidwell.Deadlock `RollupController` (`deadlock/rollups`). Administrator only. */
@Injectable({ providedIn: 'root' })
export class DeadlockRollupRepository {
    private api = inject(ApiClient);

    /**
     * Starts a rebuild of the daily rollups in the background; the `RollupUpdater` service's status shows its progress.
     * Dates are `yyyy-MM-dd`. A side left out reaches to the first or last day with matches.
     */
    rebuild(from?: string | null, to?: string | null): Observable<RollupRebuildRange> {
        return this.api.post<RollupRebuildRange>(`${DEADLOCK_API_URL}/rollups/rebuild`, null, { auth: true, params: { from, to } });
    }
}
