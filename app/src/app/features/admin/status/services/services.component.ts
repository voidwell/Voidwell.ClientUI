import { Component, computed, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DeadlockServicesRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { ServiceState } from '@core/api/models/ps2/admin.model';
import { ServicesRepository } from '@core/api/ps2/services.repository';
import { PLATFORMS, PlatformInfo } from '@core/platform/platforms';
import { StatusSectionComponent } from '../status-section/status-section.component';
import { DEADLOCK_INFO, StatusSource } from '../status-source';
import { ROLLUP_SERVICE, RollupRebuildComponent } from './rollup-rebuild/rollup-rebuild.component';
import { ServiceListComponent } from './service-list/service-list.component';

type SetEnabled = (serviceName: string, enabled: boolean) => Observable<ServiceState>;
type ServiceSource = StatusSource<ServiceState> & { setEnabled: SetEnabled };

/** The background services of each PlanetSide instance and of Deadlock. */
@Component({
    templateUrl: './services.component.html',
    styleUrls: ['./services.component.css'],
    imports: [StatusSectionComponent, ServiceListComponent, RollupRebuildComponent]
})

export class ServicesComponent {
    private servicesRepository = inject(ServicesRepository);
    private deadlockRepository = inject(DeadlockServicesRepository);

    readonly deadlock = this.deadlockSource();
    readonly sources: ServiceSource[] = [...PLATFORMS.map(platform => this.platformSource(platform)), this.deadlock];
    readonly rollupUpdater = computed(() => this.deadlock.items().find(service => service.name === ROLLUP_SERVICE));

    onServiceChange(source: ServiceSource, changed: ServiceState) {
        source.items.update(services => services.map(service => service.name === changed.name ? changed : service));
    }

    private platformSource(platform: PlatformInfo): ServiceSource {
        const api = this.servicesRepository;
        const setEnabled: SetEnabled = (name, enabled) => enabled ? api.enable(name, platform.id) : api.disable(name, platform.id);
        return Object.assign(new StatusSource(platform, () => api.getStatuses(platform.id)), { setEnabled });
    }

    private deadlockSource(): ServiceSource {
        const api = this.deadlockRepository;
        const setEnabled: SetEnabled = (name, enabled) => enabled ? api.enable(name) : api.disable(name);
        return Object.assign(new StatusSource(DEADLOCK_INFO, () => api.getStatuses()), { setEnabled });
    }
}
