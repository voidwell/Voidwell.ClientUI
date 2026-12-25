import { Component, input } from '@angular/core';
import { MatCard } from '@angular/material/card';
import { LoaderComponent, LoaderVariant } from '@shared/ui/loader/loader.component';
import { PlatformSectionComponent } from '@shared/ui/platform-section/platform-section.component';
import { StatusSource } from '../status-source';

/** The section of one API instance: a loader while it is asked, a way to try again when that fails, then the content. */
@Component({
    selector: 'vw-status-section',
    templateUrl: './status-section.component.html',
    styleUrl: './status-section.component.css',
    imports: [MatCard, LoaderComponent, PlatformSectionComponent]
})
export class StatusSectionComponent {
    readonly source = input.required<StatusSource<unknown>>();
    /** How many items the section shows. */
    readonly count = input.required<number>();
    readonly loader = input<LoaderVariant>('card');
}
