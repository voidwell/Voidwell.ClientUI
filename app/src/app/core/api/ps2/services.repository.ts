import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Ps2ApiClient } from './ps2-api-client';
import { PS2_API_URL } from '../api-routes';
import { ServiceState } from '../models/ps2/admin.model';
import { Ps2Platform } from '../models/ps2/common.model';

/** Voidwell.DaybreakGames `ServicesController` (`ps2/services`). Administrator only. */
@Injectable({ providedIn: 'root' })
export class ServicesRepository {
    private api = inject(Ps2ApiClient);
    private readonly url = `${PS2_API_URL}/services`;

    /** The service states of one Daybreak instance. */
    getStatuses(platform: Ps2Platform): Observable<ServiceState[]> {
        return this.api.get<ServiceState[]>(`${this.url}/status`, { auth: true, platform });
    }

    getStatus(serviceName: string, platform: Ps2Platform): Observable<ServiceState> {
        return this.api.get<ServiceState>(`${this.url}/${serviceName}/status`, { auth: true, platform });
    }

    enable(serviceName: string, platform: Ps2Platform): Observable<ServiceState> {
        return this.api.post<ServiceState>(`${this.url}/${serviceName}/enable`, null, { auth: true, platform });
    }

    disable(serviceName: string, platform: Ps2Platform): Observable<ServiceState> {
        return this.api.post<ServiceState>(`${this.url}/${serviceName}/disable`, null, { auth: true, platform });
    }
}
