import { Component, computed, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { DeadlockServicesRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { PlatformServiceState, ServiceState } from '@core/api/models/ps2/admin.model';
import { Ps2Platform } from '@core/api/models/ps2/common.model';
import { ServicesRepository } from '@core/api/ps2/services.repository';
import { LoaderComponent } from '@shared/ui/loader/loader.component';
import { ErrorCardComponent } from '@shared/ui/error-card/error-card.component';
import { PlatformSectionComponent } from '@shared/ui/platform-section/platform-section.component';
import { groupByPlatform } from '@shared/utils/platforms';
import { DEADLOCK_SECTION } from '../deadlock-section';
import { ROLLUP_SERVICE, RollupRebuildComponent } from './rollup-rebuild/rollup-rebuild.component';
import { ServiceListComponent } from './service-list/service-list.component';

type ServiceSwitch = (serviceName: string, enabled: boolean) => Observable<ServiceState>;

/** The background services of the PlanetSide instances and of Deadlock. The two load apart, so one shows when the other is down. */
@Component({
    templateUrl: './services.component.html',
    styleUrls: ['./services.component.css'],
    imports: [LoaderComponent, ErrorCardComponent, PlatformSectionComponent, ServiceListComponent, RollupRebuildComponent]
})

export class ServicesComponent {
    private servicesRepository = inject(ServicesRepository);
    private deadlockRepository = inject(DeadlockServicesRepository);

    readonly isLoading = signal(true);
    readonly hasError = signal(false);
    private readonly services = signal<PlatformServiceState[]>([]);
    readonly serviceGroups = computed(() => groupByPlatform(this.services()));

    readonly deadlockSection = DEADLOCK_SECTION;
    readonly deadlockLoading = signal(true);
    readonly deadlockError = signal(false);
    readonly deadlockServices = signal<ServiceState[]>([]);
    readonly rollupUpdater = computed(() => this.deadlockServices().find(service => service.name === ROLLUP_SERVICE));

    readonly platformSwitch: Record<Ps2Platform, ServiceSwitch> = {
        pc: this.switchFor('pc'),
        ps4us: this.switchFor('ps4us'),
        ps4eu: this.switchFor('ps4eu')
    };
    readonly deadlockSwitch: ServiceSwitch = (name, enabled) =>
        enabled ? this.deadlockRepository.enable(name) : this.deadlockRepository.disable(name);

    constructor() {
        this.servicesRepository.getAllStatuses()
            .pipe(finalize(() => this.isLoading.set(false)))
            .subscribe({
                next: services => this.services.set(services),
                error: () => this.hasError.set(true)
            });

        this.deadlockRepository.getStatuses()
            .pipe(finalize(() => this.deadlockLoading.set(false)))
            .subscribe({
                next: services => this.deadlockServices.set(services),
                error: () => this.deadlockError.set(true)
            });
    }

    onServiceChange(platform: Ps2Platform, changed: ServiceState) {
        this.services.update(services => services.map(service =>
            service.platform === platform && service.name === changed.name ? { ...changed, platform } : service));
    }

    onDeadlockChange(changed: ServiceState) {
        this.deadlockServices.update(services => services.map(service => service.name === changed.name ? changed : service));
    }

    private switchFor(platform: Ps2Platform): ServiceSwitch {
        return (name, enabled) => enabled ? this.servicesRepository.enable(name, platform) : this.servicesRepository.disable(name, platform);
    }
}
