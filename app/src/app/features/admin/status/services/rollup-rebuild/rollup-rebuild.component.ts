import { Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatCard, MatCardContent, MatCardTitle } from '@angular/material/card';
import { MatDatepicker, MatDatepickerInput, MatDatepickerToggle } from '@angular/material/datepicker';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { timer } from 'rxjs';
import { exhaustMap, map } from 'rxjs/operators';
import { DeadlockRollupRepository, DeadlockServicesRepository } from '@core/api/deadlock/deadlock-admin.repository';
import { RollupUpdaterDetails } from '@core/api/models/deadlock/deadlock.model';
import { ServiceState } from '@core/api/models/ps2/admin.model';
import { getErrorMessage } from '@core/util/error-message';
import { ErrorMessageComponent } from '@shared/ui/error-message/error-message.component';

/** The Deadlock service that keeps the rollups, and whose details show the progress of a rebuild. */
export const ROLLUP_SERVICE = 'RollupUpdater';

/** How often the progress of a running rebuild is read. */
export const PROGRESS_INTERVAL_MS = 10000;

/** Starts a rebuild of Deadlock's daily rollups and follows it until it is done, whoever started it. */
@Component({
    selector: 'vw-rollup-rebuild',
    templateUrl: './rollup-rebuild.component.html',
    styleUrl: './rollup-rebuild.component.css',
    imports: [
        MatCard, MatCardTitle, MatCardContent, MatFormField, MatInput, MatSuffix, MatDatepicker, MatDatepickerInput, MatDatepickerToggle,
        ReactiveFormsModule, ErrorMessageComponent
    ]
})
export class RollupRebuildComponent {
    private readonly rollups = inject(DeadlockRollupRepository);
    private readonly services = inject(DeadlockServicesRepository);
    private readonly destroyRef = inject(DestroyRef);

    /** The state of the `RollupUpdater` service. */
    readonly service = input.required<ServiceState>();
    /** The service's state as last read, for the parent to put in its list. */
    readonly serviceChange = output<ServiceState>();

    readonly form = new FormGroup({
        from: new FormControl<Date | null>(null),
        to: new FormControl<Date | null>(null)
    });

    readonly isStarting = signal(false);
    readonly errorMessage = signal<string | null>(null);

    readonly details = computed(() => rollupDetails(this.service().details));
    readonly isRunning = computed(() => this.details().rebuild?.startsWith('Rebuilding') ?? false);
    /** Why the last rebuild failed; a failed hourly update is left to the service's details. */
    readonly failure = computed(() => this.details().rebuild?.endsWith('failed') ? this.details().lastError ?? null : null);

    /** What is wrong with the dates. Text that is no date reads as an empty field, which would mean every day. */
    readonly dateError = toSignal(this.form.events.pipe(map(() => this.checkDates())), { initialValue: null });

    constructor() {
        effect(onCleanup => {
            if (!this.isRunning()) {
                return;
            }
            const polling = timer(PROGRESS_INTERVAL_MS, PROGRESS_INTERVAL_MS)
                .pipe(exhaustMap(() => this.services.getStatus(ROLLUP_SERVICE)))
                .subscribe(this.progressObserver);
            onCleanup(() => polling.unsubscribe());
        });
    }

    rebuild() {
        const from = dateString(this.form.value.from);
        const to = dateString(this.form.value.to);
        if (this.isStarting() || this.isRunning() || this.checkDates() || !confirm(confirmation(from, to))) {
            return;
        }

        this.isStarting.set(true);
        this.errorMessage.set(null);

        this.rollups.rebuild(from, to).subscribe({
            next: () => {
                this.isStarting.set(false);
                this.services.getStatus(ROLLUP_SERVICE).subscribe(this.progressObserver);
            },
            error: (error: unknown) => {
                this.isStarting.set(false);
                this.errorMessage.set(getErrorMessage(error));
            }
        });
    }

    private readonly progressObserver = {
        next: (state: ServiceState) => {
            // The answer can arrive after the user has left the page, when there is no one left to tell
            if (!this.destroyRef.destroyed) {
                this.serviceChange.emit(state);
            }
        },
        error: () => this.errorMessage.set('Unable to read the progress of the rebuild. It carries on; reload the page to check on it.')
    };

    private checkDates(): string | null {
        if (this.form.invalid) {
            return 'Enter a valid date, or leave it empty.';
        }
        const { from, to } = this.form.value;
        return from && to && from > to ? 'The first day must not be after the last.' : null;
    }
}

function rollupDetails(details: unknown): RollupUpdaterDetails {
    return typeof details === 'object' && details !== null ? details : {};
}

/** The day picked, as `yyyy-MM-dd`. The picker gives local midnight, so the local date is the one meant. */
function dateString(date: Date | null | undefined): string | null {
    if (!date) {
        return null;
    }
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');
}

function confirmation(from: string | null, to: string | null): string {
    const days = !from && !to ? 'every day with matches'
        : `${from ?? 'the first day with matches'} to ${to ?? 'the last day with matches'}`;
    return `Rebuild the rollups for ${days}? Each day can take several minutes, hourly updates wait until it is done, and it can't be stopped from here.`;
}
