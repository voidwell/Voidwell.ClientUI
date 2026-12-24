import { NavNode, visibleNavNodes } from './vw-navigation.component';

function node(name: string, roles?: string[], children: NavNode[] = []): NavNode {
    return { name, url: `/${name}`, icon: null, exact: false, children, roles };
}

describe('visibleNavNodes', () => {
    const nodes = [node('home'), node('deadlock', ['Administrator'], [node('heroes')]), node('ps2', undefined, [node('admin-only', ['Administrator'])])];

    it('hides role-restricted nodes from signed-out users', () => {
        expect(visibleNavNodes(nodes, []).map(a => a.name)).toEqual(['home', 'ps2']);
    });

    it('hides role-restricted nodes from users without the role', () => {
        expect(visibleNavNodes(nodes, ['Blog']).map(a => a.name)).toEqual(['home', 'ps2']);
    });

    it('shows role-restricted nodes, with their children, to users with the role', () => {
        const visible = visibleNavNodes(nodes, ['Administrator']);

        expect(visible.map(a => a.name)).toEqual(['home', 'deadlock', 'ps2']);
        expect(visible[1].children.map(a => a.name)).toEqual(['heroes']);
    });

    it('filters children too', () => {
        expect(visibleNavNodes(nodes, [])[1].children).toEqual([]);
        expect(visibleNavNodes(nodes, ['Administrator'])[2].children.map(a => a.name)).toEqual(['admin-only']);
    });
});
