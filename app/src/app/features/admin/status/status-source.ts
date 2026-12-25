import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { PlatformInfo } from '@core/platform/platforms';

/** The name and icon of the Deadlock section, which follows those of the PlanetSide platforms. */
export const DEADLOCK_INFO = { id: 'deadlock', name: 'Deadlock', icon: 'mdi-gamepad-variant' } as const;

/**
 * What one API instance reports on a status page. Each instance loads by itself, so a slow or failing one neither
 * holds back nor hides the others. Create it in an injection context; it starts loading at once.
 */
export class StatusSource<T> {
    private readonly destroyRef = inject(DestroyRef);

    readonly items = signal<readonly T[]>([]);
    readonly isLoading = signal(false);
    /** Why the last load failed. */
    readonly error = signal<string | null>(null);

    constructor(readonly info: PlatformInfo | typeof DEADLOCK_INFO, private readonly request: () => Observable<T[]>) {
        this.load();
    }

    load() {
        this.isLoading.set(true);
        this.error.set(null);

        this.request().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: items => {
                this.items.set(items);
                this.isLoading.set(false);
            },
            error: (error: unknown) => {
                this.error.set(`${this.info.name} ${isUnanswered(error) ? "didn't respond" : 'returned an error'}.`);
                this.isLoading.set(false);
            }
        });
    }
}

/** Whether a request ended without an answer: it ran out of time, or never reached the server. */
function isUnanswered(error: unknown): boolean {
    return typeof error === 'object' && error !== null
        && (('name' in error && error.name === 'TimeoutError') || ('status' in error && error.status === 0));
}
