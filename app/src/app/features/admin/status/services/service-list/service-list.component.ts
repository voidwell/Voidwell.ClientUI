import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { JsonPipe } from '@angular/common';
import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { MatSlideToggle, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { Observable } from 'rxjs';
import { ServiceLockedError, ServiceState } from '@core/api/models/ps2/admin.model';
import { getErrorMessage } from '@core/util/error-message';
import { ErrorMessageComponent } from '@shared/ui/error-message/error-message.component';

let nextId = 0;

/** The background services of one API instance, each with its switch, its lock and its details. */
@Component({
    selector: 'vw-service-list',
    templateUrl: './service-list.component.html',
    styleUrl: './service-list.component.css',
    imports: [ErrorMessageComponent, MatCard, MatSlideToggle, JsonPipe]
})
export class ServiceListComponent {
    private readonly destroyRef = inject(DestroyRef);
    private readonly id = nextId++;

    readonly services = input.required<readonly ServiceState[]>();
    /** Asks the instance to turn a service on or off; answers with its new state. */
    readonly setEnabled = input.required<(serviceName: string, enabled: boolean) => Observable<ServiceState>>();
    /** A service's new state, for the parent to put in its list. */
    readonly serviceChange = output<ServiceState>();

    /** The names of the services whose details are open, and of those waiting for an answer. */
    readonly open = signal<ReadonlySet<string>>(new Set());
    readonly pending = signal<ReadonlySet<string>>(new Set());
    readonly errors = signal<Record<string, string | null>>({});

    toggleDetails(service: ServiceState) {
        this.open.update(open => withToggled(open, service.name));
    }

    onToggle(service: ServiceState, event: MatSlideToggleChange) {
        const name = service.name;
        this.pending.update(pending => new Set(pending).add(name));
        this.errors.update(errors => ({ ...errors, [name]: null }));

        this.setEnabled()(name, event.checked).subscribe({
            next: state => {
                this.settle(name);
                this.change({ ...service, ...state });
            },
            error: (error: unknown) => {
                this.settle(name);
                this.errors.update(errors => ({ ...errors, [name]: getErrorMessage(error) }));
                event.source.checked = !event.checked;
                if (isLockedError(error)) {
                    // Locked since the page loaded; show it so the switch stops being offered
                    this.change({ ...service, isLocked: true, lockedBy: error.error.lockedBy ?? null });
                }
            }
        });
    }

    lockId(service: ServiceState): string {
        return `service-lock-${this.id}-${service.name}`;
    }

    lockTitle(service: ServiceState): string {
        return `Set by ${service.lockedBy ?? 'the server configuration'}, so it can't be changed here`;
    }

    private settle(name: string) {
        this.pending.update(pending => new Set([...pending].filter(other => other !== name)));
    }

    /** The answer can arrive after the user has left the page, when there is no one left to tell. */
    private change(service: ServiceState) {
        if (!this.destroyRef.destroyed) {
            this.serviceChange.emit(service);
        }
    }
}

function withToggled(names: ReadonlySet<string>, name: string): ReadonlySet<string> {
    const next = new Set(names);
    if (!next.delete(name)) {
        next.add(name);
    }
    return next;
}

function isLockedError(error: unknown): error is HttpErrorResponse & { error: ServiceLockedError } {
    return error instanceof HttpErrorResponse && error.status === HttpStatusCode.Conflict
        && typeof error.error === 'object' && error.error !== null && 'message' in error.error;
}
