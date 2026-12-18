// NetgetMachineView.tsx -- one machine as netget serves it, read-only: its main server name and the namespaces it
// resolves (the installation's root, the ones the operator added). Choosing a namespace opens its netget branch
// (NetgetTreeView: apps, domains). Reads nothing itself: the caller hands it what netget answers, and the branch of each
// namespace through `branchOf`.
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import Icon from '@/gui/Atoms/Icon/Icon';
import NetgetTreeView, { type NetgetTreeViewProps } from './NetgetTreeView';
import { NAMESPACE_SOURCE_TEXT, describeNetgetMachine, type NetgetNamespaceRow } from './netgetTreePresentation';

export type NetgetMachineViewProps = {
  /** netget.main.server.name (`netget.site`); none when the machine has not set one */
  mainServer?: string | null;
  /** how the machine is reached when it has no main server name (`127.0.0.1`) */
  address?: string;
  namespaces?: readonly NetgetNamespaceRow[];
  /** the branch of one namespace, as NetgetTreeView takes it (without root / mainServer) */
  branchOf?: (namespace: string) => Omit<NetgetTreeViewProps, 'root' | 'mainServer'> | undefined;
  /** the namespace open first; default the installation's root */
  initial?: string;
  'data-gui-node-id'?: string;
};

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

export function NetgetMachineView({ mainServer, address, namespaces, branchOf, initial, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget' }: NetgetMachineViewProps) {
  const view = describeNetgetMachine({ mainServer, namespaces });
  const [open, setOpen] = React.useState<string | undefined>(initial ?? view.namespaces[0]?.name);
  const branch = open ? branchOf?.(open) : undefined;
  return (
    <Box data-gui-node-id={nodeId} data-gui-component="NetgetMachine" sx={{ width: '100%', maxWidth: 680, mx: 'auto', px: 2, pt: 3, boxSizing: 'border-box' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Icon name="dns" />
        <Typography component="h1" sx={{ ...mono, fontSize: '1rem', fontWeight: 600 }} data-gui-node-id={nodeId + '.mainServer'}>
          {view.mainServer ?? address ?? 'this machine'}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {view.mainServer ? 'main server' : 'no main server name set'}
        </Typography>
      </Box>

      <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary', letterSpacing: '0.12em', mt: 2.5, mb: 0.5 }}>
        Namespaces it serves · {view.namespaces.length}
      </Typography>
      {view.namespaces.length === 0 && <Typography variant="body2" sx={{ color: 'text.secondary' }}>None yet.</Typography>}
      <Box component="ul" role="list" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {view.namespaces.map((n) => {
          const selected = n.name === open;
          return (
            <Box
              component="li" key={n.name} role="button" tabIndex={0} aria-pressed={selected}
              data-gui-node-id={nodeId + '.namespaces.' + n.name}
              onClick={() => setOpen(n.name)}
              onKeyDown={(e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(n.name); } }}
              sx={{
                display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.75, borderRadius: 1, cursor: 'pointer',
                border: '1px solid', borderColor: selected ? 'primary.main' : 'transparent',
                '&:hover': { bgcolor: 'action.hover' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
              }}
            >
              <Icon name="hub" fontSize="small" />
              <Typography sx={{ ...mono, fontWeight: 600 }}>{n.name}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{NAMESPACE_SOURCE_TEXT[n.source]}</Typography>
              <Box sx={{ flex: 1 }} />
              {n.monad && <Typography variant="caption" sx={{ ...mono, color: 'text.secondary' }}>monad {n.monad}</Typography>}
              {n.live !== undefined && (
                <Typography variant="caption" sx={{ color: n.live ? 'success.main' : 'warning.main' }}>{n.live ? 'answering' : 'not answering'}</Typography>
              )}
            </Box>
          );
        })}
      </Box>

      {open && (
        <Box sx={{ mt: 1, mx: -2, pb: 3 }}>
          <NetgetTreeView root={open} mainServer={view.mainServer} {...(branch ?? {})} embedded data-gui-node-id={nodeId + '.tree'} />
        </Box>
      )}
    </Box>
  );
}

export default NetgetMachineView;
