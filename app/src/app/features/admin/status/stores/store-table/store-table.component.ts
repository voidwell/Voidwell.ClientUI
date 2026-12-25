import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, model, output, signal } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { MatSort, MatSortHeader, Sort } from '@angular/material/sort';
import { Observable } from 'rxjs';
import { LastStoreUpdate } from '@core/api/models/ps2/admin.model';
import { getErrorMessage } from '@core/util/error-message';
import { ErrorMessageComponent } from '@shared/ui/error-message/error-message.component';
import { SortCell, sortRows } from '../../../../planetside/components/combat-report/combat-report-figures';
import { formatTimeSpan, parseTimeSpan } from '../../../admin-figures';

/** The reference-data stores of one API instance, each with a button that updates it now. */
@Component({
    selector: 'vw-store-table',
    templateUrl: './store-table.component.html',
    imports: [ErrorMessageComponent, MatCard, MatIcon, MatSort, MatSortHeader, DatePipe]
})
export class StoreTableComponent {
    private readonly destroyRef = inject(DestroyRef);

    readonly stores = input.required<readonly LastStoreUpdate[]>();
    /** Shared by every table on the page. */
    readonly sort = model.required<Sort>();
    /** Asks the instance to update a store; answers with its new update time. */
    readonly refresh = input.required<(storeName: string) => Observable<LastStoreUpdate>>();
    /** A store's new state, for the parent to put in its list. */
    readonly storeChange = output<LastStoreUpdate>();

    readonly rows = computed(() => sortRows([...this.stores()], this.sort(), storeCell));
    /** The names of the stores whose details are open, and of those being updated. */
    readonly expanded = signal<ReadonlySet<string>>(new Set());
    readonly pending = signal<ReadonlySet<string>>(new Set());
    readonly errorMessage = signal<string | null>(null);

    interval(store: LastStoreUpdate): string {
        return formatTimeSpan(store.updateInterval);
    }

    toggle(store: LastStoreUpdate) {
        this.expanded.update(open => {
            const next = new Set(open);
            if (!next.delete(store.storeName)) {
                next.add(store.storeName);
            }
            return next;
        });
    }

    onRefresh(store: LastStoreUpdate) {
        const name = store.storeName;
        this.pending.update(pending => new Set(pending).add(name));
        this.errorMessage.set(null);

        this.refresh()(name).subscribe({
            next: updated => {
                this.settle(name);
                // The answer can arrive after the user has left the page, when there is no one left to tell
                if (!this.destroyRef.destroyed) {
                    this.storeChange.emit({ ...store, ...updated });
                }
            },
            error: (error: unknown) => {
                this.settle(name);
                this.errorMessage.set(`${name}: ${getErrorMessage(error) ?? 'the update failed.'}`);
            }
        });
    }

    private settle(name: string) {
        this.pending.update(pending => new Set([...pending].filter(other => other !== name)));
    }
}

function storeCell(store: LastStoreUpdate, column: string): SortCell {
    switch (column) {
        case 'updateInterval': return parseTimeSpan(store.updateInterval);
        case 'lastUpdated': return store.lastUpdated ? Date.parse(store.lastUpdated) : null;
        default: return store.storeName;
    }
}
