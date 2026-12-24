import { ChangeDetectorRef, Component, OnDestroy, NgZone, effect, inject } from '@angular/core';
import { Router, RouterLinkActive, RouterLink } from '@angular/router';
import { MediaMatcher } from '@angular/cdk/layout';
import { MatTreeNestedDataSource, MatTree, MatTreeNodeDef, MatTreeNodeToggle, MatNestedTreeNode, MatTreeNodeOutlet } from '@angular/material/tree';
import { NestedTreeControl } from '@angular/cdk/tree';
import { Subscription } from 'rxjs';
import { Store } from '@ngrx/store';
import { AppState, selectAuthState } from '../../store/app.states';
import { NavMenuService } from '../nav-menu.service';
import { MatSidenavContainer, MatSidenav, MatSidenavContent } from '@angular/material/sidenav';
import { NgClass, NgTemplateOutlet } from '@angular/common';
import { MatNavList } from '@angular/material/list';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { PlatformPickerComponent } from '../../platform/platform-picker/platform-picker.component';

export class NavNode {
    name: string;
    url: string;
    icon: string;
    exact: boolean;
    children: NavNode[];
    /** Show the PlanetSide platform picker above the children. */
    platformPicker?: boolean;
    /** Only shown to users with one of these roles. The route itself stays open to anyone who knows the URL. */
    roles?: string[];
}

/** The nodes the user may see: those without roles, and those with one of the user's roles. */
export function visibleNavNodes(nodes: NavNode[], userRoles: readonly string[]): NavNode[] {
    return nodes
        .filter(node => !node.roles || node.roles.some(role => userRoles.includes(role)))
        .map(node => ({ ...node, children: visibleNavNodes(node.children, userRoles) }));
}

const NAV_DATA: NavNode[] = [
    {
        name: 'Home',
        url: '/',
        icon: 'mdi-home',
        exact: true,
        children: []
    },
    {
        name: 'Blog',
        url: '/blog',
        icon: 'mdi-message-text',
        exact: false,
        children: []
    },
    {
        name: 'Planetside 2',
        url: '/ps2',
        icon: 'mdi-gamepad-variant',
        exact: false,
        platformPicker: true,
        children: [
            {
                name: 'News',
                url: '/ps2/news',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Alerts',
                url: '/ps2/alerts',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Events',
                url: '/ps2/events',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Map',
                url: '/ps2/map',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Server Status',
                url: '/ps2/worlds',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Weapon Tracker',
                url: '/ps2/oracle',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Player Ranks',
                url: '/ps2/ranks',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Population',
                url: '/ps2/population',
                icon: null,
                exact: false,
                children: []
            },
            {
                name: 'Bulk Stats',
                url: '/ps2/bulk',
                icon: null,
                exact: false,
                children: []
            }
        ]
    },
    {
        name: 'Deadlock',
        url: '/deadlock',
        icon: 'mdi-gamepad-variant',
        exact: false,
        roles: ['Administrator'],
        children: [
            { name: 'Overview', url: '/deadlock/overview', icon: null, exact: false, children: [] },
            { name: 'Heroes', url: '/deadlock/heroes', icon: null, exact: false, children: [] },
            { name: 'Items', url: '/deadlock/items', icon: null, exact: false, children: [] },
            { name: 'Matches', url: '/deadlock/matches', icon: null, exact: false, children: [] }
        ]
    }
];

@Component({
    selector: 'vw-navigation',
    templateUrl: './vw-navigation.component.html',
    styleUrls: ['./vw-navigation.component.css'],
    imports: [MatSidenavContainer, MatSidenav, NgClass, NgTemplateOutlet, MatNavList, MatIconButton, MatIcon, MatTree, MatTreeNodeDef, MatTreeNodeToggle, RouterLinkActive, RouterLink, MatNestedTreeNode, MatTreeNodeOutlet, MatSidenavContent, PlatformPickerComponent]
})
export class VWNavigationComponent implements OnDestroy {
    navMenuService = inject(NavMenuService);
    zone = inject(NgZone);
    router = inject(Router);
    private cdr = inject(ChangeDetectorRef);
    private authState = inject<Store<AppState>>(Store).selectSignal(selectAuthState);

    public sidenavState: boolean;
    public mobileQuery: MediaQueryList;
    private routerSub: Subscription;

    nestedTreeControl: NestedTreeControl<NavNode>;
    public nestedDataSource: MatTreeNestedDataSource<NavNode>;

    private mobileQueryListener: (mql: MediaQueryListEvent) => void;

    constructor() {
        const media = inject(MediaMatcher);

        this.navMenuService.onToggle.subscribe(state => {
            this.sidenavState = state;
            this.cdr.markForCheck();
        });

        this.nestedTreeControl = new NestedTreeControl<NavNode>(this._getChildren);
        this.nestedDataSource = new MatTreeNestedDataSource();

        // The menu follows the signed-in user's roles, so it changes when they sign in or out.
        effect(() => {
            this.nestedDataSource.data = visibleNavNodes(NAV_DATA, this.authState().userRoles ?? []);
            this.cdr.markForCheck();
        });

        this.mobileQuery = media.matchMedia('(max-width: 1279px)');
        this.mobileQueryListener = (mql) => {
            if (mql.matches) {
                this.zone.run(() => {
                    this.navMenuService.close();
                });
            } else {
                this.zone.run(() => {
                    this.navMenuService.open();
                });
            }
        };
        this.mobileQuery.addListener(this.mobileQueryListener);

        if (this.mobileQuery.matches) {
            this.navMenuService.close();
        } else {
            this.navMenuService.open();
        }

        this.routerSub = this.router.events.subscribe((result) => {
            const activeParentNode = this.nestedDataSource.data.find(node => (node.exact && this.router.url === node.url) || (!node.exact && this.router.url.startsWith(node.url)));
            if (activeParentNode && activeParentNode.children.length > 0) {
                this.nestedTreeControl.expandDescendants(activeParentNode);
            }
            this.cdr.markForCheck();
        });
    }

    public closed() {
        this.navMenuService.close();
    }

    public hasNestedChild = (_: number, nodeData: NavNode) => nodeData.children.length > 0;

    private _getChildren = (node: NavNode) => node.children;

    ngOnDestroy(): void {
        this.mobileQuery.removeListener(this.mobileQueryListener);
        this.routerSub.unsubscribe();
    }
}
