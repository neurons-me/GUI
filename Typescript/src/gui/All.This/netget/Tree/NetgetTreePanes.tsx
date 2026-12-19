// NetgetTreePanes.tsx -- the machine's tree unfolded out of the netget BRAND, the way the person's tree unfolds out of the
// QR: Gateway · Monad mesh · Namespaces are the brand capsule's icons, each open one is a pane joined to its icon by a
// line (BranchPanes), and the open walks are the page's fragment (#namespaces.localhost.webapps+gateway.owners), written
// into the brand's address. Pressing the brand folds its icons; the panes then keep only what was walked to.
import * as React from 'react';
import BranchPanes, { BrandCollapsedContext, brandItemAnchor, type BranchPane } from '@/gui/Layout/BranchPanes/BranchPanes';
import { useBranchFragment } from '@/gui/Layout/BranchPanes/useBranchFragment';
import { branchExpression, pathOf, walksOf } from '@/gui/Layout/BranchPanes/branchPath';
import NetgetBranch from './NetgetBranch';
import { netgetTreeChildren, type NetgetMachineInput } from './netgetMachineTree';

const KNOWN = ['gateway', 'monads', 'namespaces'] as const;
const TONES = { gateway: 'primary', monads: 'secondary', namespaces: 'info' } as const;

export default function NetgetTreePanes({ machine, nodeId = 'GUI.netget.tree' }: { machine: NetgetMachineInput; nodeId?: string }) {
  // the brand's icons are the tree's first level, with what it says of each (owner devowner, 2 registered…)
  const top = netgetTreeChildren(machine, []);
  const items = React.useMemo(() => top.map((n) => ({ id: n.id, label: n.label, icon: typeof n.icon === 'string' ? n.icon : undefined })), [JSON.stringify(top.map((n) => [n.id, n.label, n.icon]))]);
  const tree = useBranchFragment({ known: KNOWN as unknown as string[], tones: TONES, brand: items });
  const collapsed = React.useContext(BrandCollapsedContext);
  const panes: BranchPane[] = tree.branches.map((b) => {
    const node = top.find((n) => n.id === b.id);
    return {
      id: b.id, title: node?.label ?? b.id, icon: typeof node?.icon === 'string' ? node.icon : undefined, anchor: brandItemAnchor(b.id),
      tone: TONES[b.id as keyof typeof TONES], expression: branchExpression(b),
      content: <NetgetBranch root={b.id} machine={machine} path={pathOf(tree.branches, b.id)} onPath={(p) => tree.setPath(b.id, p)}
        walks={walksOf(b)} onToggle={(n) => tree.toggleNode(b.id, n)} leafOnly={collapsed} />,
    };
  });
  return (
    <BranchPanes nodeId={nodeId} panes={panes} leafOnly={collapsed} collapsed={tree.collapsed} onToggleCollapse={tree.toggleCollapsed} onClose={tree.close} focus={tree.focus} />
  );
}
