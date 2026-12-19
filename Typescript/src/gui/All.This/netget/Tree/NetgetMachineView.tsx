// NetgetMachineView.tsx -- one machine as netget serves it, read-only: its main server name and the namespaces it
// resolves (the installation's root, the ones the operator added). Choosing a namespace opens its netget branch
// (NetgetTreeView: apps, domains). Reads nothing itself: the caller hands it what netget answers, and the branch of each
// namespace through `branchOf`.
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import Icon from '@/gui/Atoms/Icon/Icon';
import NetgetTreeView, { type NetgetTreeViewProps } from './NetgetTreeView';
import { NAMESPACE_SOURCE_TEXT, EVIDENCE_STATE_TEXT, SOURCE_READ_TEXT, describeNetgetMachine, type NetgetNamespaceRow, type NetgetSourceRead } from './netgetTreePresentation';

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
  /** the main server name could not be read: say "not known", never "no main server name set" */
  mainServerUnknown?: boolean;
  /** the list could not be read (why): said instead of "None yet." */
  namespacesUnknown?: string;
  /** how much of the machine the list covers, when it is not all of it (`only this gateway's own root`) */
  coverage?: string;
  /** the reads this view was built from (its provenance), shown under it */
  sources?: readonly NetgetSourceRead[];
  'data-gui-node-id'?: string;
};

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

const toneColor = { ok: 'success.main', warn: 'warning.main', muted: 'text.secondary' } as const;

export function NetgetMachineView({ mainServer, address, namespaces, branchOf, initial, mainServerUnknown, namespacesUnknown, coverage, sources, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget' }: NetgetMachineViewProps) {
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
          {view.mainServer ? 'main server' : mainServerUnknown ? 'main server name not known' : 'no main server name set'}
        </Typography>
      </Box>

      <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary', letterSpacing: '0.12em', mt: 2.5, mb: 0.5 }}>
        Namespaces it serves · {view.namespaces.length}
      </Typography>
      {coverage && <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 0.5 }} data-gui-node-id={nodeId + '.coverage'}>{coverage}</Typography>}
      {view.namespaces.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-gui-node-id={nodeId + '.namespaces.state'}>
          {namespacesUnknown ? 'Not known: ' + namespacesUnknown : 'None.'}
        </Typography>
      )}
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
              {n.states && n.states.map((st) => (
                <Typography key={st} variant="caption" data-evidence-state={st} sx={{ color: toneColor[EVIDENCE_STATE_TEXT[st].tone] }}>{EVIDENCE_STATE_TEXT[st].text}</Typography>
              ))}
              {!n.states && n.live !== undefined && (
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

      {sources && sources.length > 0 && (
        <Box data-gui-node-id={nodeId + '.sources'} sx={{ mt: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
          <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary', letterSpacing: '0.12em', mb: 0.5 }}>Read from</Typography>
          {sources.map((s) => (
            <Box key={s.source} data-source-read={s.readState} sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.25, minWidth: 0 }}>
              <Typography variant="caption" sx={{ ...mono, whiteSpace: 'nowrap' }}>{s.source}</Typography>
              <Typography variant="caption" sx={{ color: s.readState === 'ok' ? 'success.main' : 'warning.main', whiteSpace: 'nowrap' }}>
                {SOURCE_READ_TEXT[s.readState]}{s.status && s.readState !== 'ok' ? ' ' + s.status : ''}
              </Typography>
              {s.established && <Typography variant="caption" sx={{ color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.established}</Typography>}
              <Box sx={{ flex: 1 }} />
              <Typography variant="caption" sx={{ ...mono, color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {s.authority ? s.authority + ' · ' : ''}{new Date(s.observedAt).toLocaleTimeString()}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

export default NetgetMachineView;
