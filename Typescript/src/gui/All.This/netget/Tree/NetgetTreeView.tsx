// NetgetTreeView.tsx -- the netget branch of a root, read-only: the apps the tree declares (each with the domains that
// reach it, its release, whether this machine serves it), the domains that reach no app, and what is declared but not
// served, with why. One screen for every environment: a machine's local root (localhost, your apps while you build
// them) and a VM's roots (their production). It reads nothing itself: the caller hands it what netget's routes answer
// (GET /apps-tree, GET /domains), so the same view runs on fixtures (Storybook) and on a real gateway.
// Writing (add a domain, publish a release) is not here: it is a signed write of the root's owner, a later step.
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import Icon from '@/gui/Atoms/Icon/Icon';
import {
  describeNetgetTree, type NetgetDomainView, type NetgetWebAppView,
  type NetgetAppRow, type NetgetDomainRow, type NetgetNotServed,
} from './netgetTreePresentation';

export type NetgetTreeViewProps = {
  /** the root this branch belongs to: a namespace this machine serves (`localhost`, `cleaker.me`) */
  root: string;
  /** the machine's own name (netget.main.server.name, e.g. `netget.site`), when it has one */
  mainServer?: string;
  apps?: readonly NetgetAppRow[];
  notServed?: readonly NetgetNotServed[];
  domains?: readonly NetgetDomainRow[];
  /** inside a view that already names the namespace and its server (NetgetMachineView): no heading of its own */
  embedded?: boolean;
  /** a read failed (netget answers 502 TREE_UNREADABLE): said, never drawn as an empty tree */
  error?: string | null;
  /** the domains could not be read (why): each app's domains are "not known", never "none" */
  domainsUnknown?: string | null;
  'data-gui-node-id'?: string;
};

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

function SectionTitle({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <Typography variant="overline" sx={{ display: 'block', color: 'text.secondary', letterSpacing: '0.12em', mt: 2.5, mb: 0.5 }}>
      {children}{typeof count === 'number' ? ` · ${count}` : ''}
    </Typography>
  );
}

export function NetgetTreeView({ root, mainServer, apps, notServed, domains, embedded = false, error, domainsUnknown, 'data-gui-node-id': nodeId = 'GUI.window.layout.content.netget.tree' }: NetgetTreeViewProps) {
  const view = describeNetgetTree({ root, mainServer, apps, notServed, domains });
  const base = nodeId;
  const empty = (what: string) => <Typography variant="body2" sx={{ color: 'text.secondary' }}>{what}</Typography>;
  // one part of a web app: an icon, what it is, its detail, its state
  const part = (id: string, icon: string, label: string, detail: React.ReactNode, state?: { text: string; ok: boolean }) => (
    <Box data-gui-node-id={id} sx={{ display: 'flex', alignItems: 'center', gap: 1, pl: 4, py: 0.25, minWidth: 0 }}>
      <Icon name={icon} fontSize="small" />
      <Typography variant="caption" sx={{ color: 'text.secondary', width: 84, flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" sx={{ ...mono, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{detail}</Typography>
      <Box sx={{ flex: 1 }} />
      {state && <Typography variant="caption" sx={{ color: state.ok ? 'success.main' : 'warning.main', whiteSpace: 'nowrap' }}>{state.text}</Typography>}
    </Box>
  );
  const webApp = (w: NetgetWebAppView) => {
    const id = base + '.webApps.' + w.name;
    return (
      <Box component="li" key={w.name} data-gui-node-id={id} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Icon name="web" />
          <Typography sx={{ ...mono, fontWeight: 600 }}>{w.name}</Typography>
          {w.title && <Typography variant="body2" sx={{ color: 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{w.title}</Typography>}
          <Box sx={{ flex: 1 }} />
          {w.source === 'node' && <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>approved for {w.owner}</Typography>}
        </Box>
        {w.files && part(id + '.files', 'folder', 'static files', w.files.release ?? w.files.entry,
          w.files.state === 'served' ? { text: 'served', ok: true } : { text: 'release not on this machine', ok: false })}
        {w.process && part(id + '.process', 'memory', 'process', w.process.entry)}
        {w.doorConflict && part(id + '.door', 'warning', 'door', 'this installation answers the name first', { text: 'conflict', ok: false })}
        {w.domains.length === 0 && domainsUnknown
          ? part(id + '.domains', 'language', 'domains', <Box component="span" sx={{ color: 'text.secondary' }}>not known</Box>)
          : w.domains.length === 0
          ? part(id + '.domains', 'language', 'domains', <Box component="span" sx={{ color: 'text.secondary' }}>none: {root}/apps/{w.name}</Box>)
          : w.domains.map((d, i) => (
            <React.Fragment key={d}>{part(id + '.domains.' + d, 'language', i === 0 ? 'domains' : '', d)}</React.Fragment>
          ))}
      </Box>
    );
  };
  const reaches = (d: NetgetDomainView) =>
    d.to === 'static' ? 'static files' : d.to === 'other' ? (d.target || d.type || '') : d.app ? `${d.app} (not served)` : '';

  return (
    <Box data-gui-node-id={base} data-gui-component="NetgetTree" sx={{ width: '100%', maxWidth: 680, mx: 'auto', px: 2, py: embedded ? 0 : 3, boxSizing: 'border-box' }}>
      {!embedded && (
        <>
          <Typography component="h1" sx={{ ...mono, fontSize: '0.95rem', color: 'text.secondary' }}>
            <Box component="span" sx={{ color: 'text.primary' }}>{root}</Box> / netget
          </Typography>
          {view.mainServer && (
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} data-gui-node-id={base + '.mainServer'}>
              served by <Box component="span" sx={mono}>{view.mainServer}</Box>
            </Typography>
          )}
        </>
      )}

      {error ? (
        <Typography role="alert" variant="body2" sx={{ mt: 2, color: 'error.main' }} data-gui-node-id={base + '.error'}>
          The gateway could not read its tree: {error}
        </Typography>
      ) : (
        <>
          <SectionTitle count={view.webApps.length}>Web apps</SectionTitle>
          {view.webApps.length === 0 && empty('No web apps under ' + root + '.')}
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>{view.webApps.map(webApp)}</Box>

          {domainsUnknown && (
            <Typography variant="body2" sx={{ mt: 1.5, color: 'warning.main' }} data-gui-node-id={base + '.domains.state'}>
              Domains not known: {domainsUnknown}
            </Typography>
          )}
          {view.otherDomains.length > 0 && (
            <>
              <SectionTitle count={view.otherDomains.length}>Domains to no web app</SectionTitle>
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {view.otherDomains.map((d) => (
                  <Box component="li" key={d.domain} data-gui-node-id={base + '.domains.' + d.domain} data-domain-to={d.to} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5, minWidth: 0 }}>
                    <Icon name="language" fontSize="small" />
                    <Typography variant="body2" sx={mono}>{d.domain}</Typography>
                    <Box sx={{ flex: 1 }} />
                    <Typography variant="caption" sx={{ ...mono, color: d.to === 'unknown' && d.app ? 'warning.main' : 'text.secondary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {reaches(d) ? '→ ' + reaches(d) : ''}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </>
          )}

          {view.notServed.length > 0 && (
            <>
              <SectionTitle count={view.notServed.length}>Declared, not served</SectionTitle>
              <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {view.notServed.map((n, i) => (
                  <Box component="li" key={(n.name ?? n.domain ?? '') + i} sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.5 }}>
                    <Typography variant="body2" sx={mono}>{n.name ?? n.domain}</Typography>
                    <Typography variant="caption" sx={{ color: 'warning.main' }}>{n.text}</Typography>
                  </Box>
                ))}
              </Box>
            </>
          )}
        </>
      )}
    </Box>
  );
}

export default NetgetTreeView;
