// NetgetBranch.tsx -- the machine's tree (netgetMachineTree.ts) through the generic BranchLevel: the same renderer, level
// menu and ▾ as Keys and Wallet. Gateway · Monads · Namespaces → a namespace → WebApps → a web app → Domains · Processes ·
// Static folders · Routes. Read-only: "+ Add" on Namespaces and on WebApps opens a preview of what would be created and
// who must sign; nothing is written from here.
import * as React from 'react';
import { Box, Typography } from '@/gui/Atoms';
import BranchLevel, { type BranchAdapter, type LevelNode } from '@/gui/Layout/BranchPanes/BranchLevel';
import { toggleWalk } from '@/gui/Layout/BranchPanes/branchPath';
import { netgetTreeChildren, netgetTreeEmpty, netgetTreeLeaf, previewNamespace, previewWebApp, type NetgetCreatePreview, type NetgetMachineInput } from './netgetMachineTree';
import { describeNetgetTree } from './netgetTreePresentation';
import MonadOrbIcon from '@/gui/Atoms/Icon/MonadOrbIcon';
import { useAskMe, useGiven, type AskAnswer } from '@/react/session/SiteIntersectionPanes';

/**
 * The site asks the visitor's namespace for one path (Site-Intersection.md): here netget asks for your name to show it
 * beside your standing. You allow or deny it at your end (the QR's Asks); netget only ever gets that one value.
 */
function AskYourName() {
  const ask = useAskMe();
  // what you gave lives with you (your intersection), not in this row: folding the tree forgets nothing
  const given = useGiven('profile.name');
  const [answer, setAnswer] = React.useState<AskAnswer | 'waiting' | null>(null);
  if (given) return <Typography variant="caption" sx={{ ...mono, display: 'block' }} data-netget-ask="granted">name: {String(given.value)} · given by you</Typography>;
  if (answer === 'waiting') return <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} data-netget-ask="waiting">asked your namespace for profile.name — answer it at your QR (Asks)</Typography>;
  return (
    <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
      <Box component="button" type="button" data-netget-ask="ask"
        onClick={() => { setAnswer('waiting'); void ask('profile.name', 'to show your name beside your standing on this gateway').then(setAnswer); }}
        sx={{ border: 0, p: 0, bgcolor: 'transparent', color: 'primary.main', cursor: 'pointer', font: 'inherit', fontSize: '0.75rem', textDecoration: 'underline' }}>
        ask for my name
      </Box>
      {answer ? <Typography variant="caption" sx={{ color: 'text.secondary' }} data-netget-ask="refused">{answer.refused ?? 'denied'}</Typography> : null}
    </Box>
  );
}

const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };
const toneColor = { ok: 'success.main', muted: 'text.secondary', in: 'info.main', out: 'warning.main' } as const;

function PreviewForm({ initial, preview, onCancel }: { initial?: string; preview: (name: string) => NetgetCreatePreview; onCancel: () => void }) {
  const [name, setName] = React.useState(initial ?? '');
  const p = preview(name);
  return (
    <Box data-netget-preview="" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box component="input" autoFocus value={name} placeholder="name" aria-label="Name"
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
        sx={{ font: 'inherit', ...mono, fontSize: '0.85rem', px: 1, py: 0.75, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', color: 'text.primary' }} />
      {p.problem ? <Typography variant="caption" sx={{ color: name ? 'warning.main' : 'text.secondary' }} data-netget-preview-problem="">{p.problem}</Typography> : null}
      {p.ok ? (
        <Box component="ol" sx={{ m: 0, pl: 2.25, display: 'flex', flexDirection: 'column', gap: 0.5 }} data-netget-preview-steps="">
          {p.steps.map((s) => <Typography key={s} component="li" variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.5 }}>{s}</Typography>)}
        </Box>
      ) : null}
      <Box component="button" type="button" onClick={onCancel}
        sx={{ alignSelf: 'flex-end', font: 'inherit', fontSize: '0.75rem', px: 1.25, py: 0.5, borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: 'transparent', color: 'text.secondary', cursor: 'pointer' }}>Close</Box>
    </Box>
  );
}

export interface NetgetBranchProps {
  machine: NetgetMachineInput;
  path: string[];
  onPath: (path: string[]) => void;
  walks?: readonly (readonly string[])[];
  onToggle?: (node: string[]) => void;
  /**
   * Every open walk, kept by the caller (several at once, like Keys and Wallet: Gateway's Owner & admins beside a
   * namespace's web app). Given with `walks`, a click toggles that node in the set (BranchLevel's rule).
   */
  onWalks?: (walks: string[][]) => void;
  leafOnly?: boolean;
  /**
   * One branch of the machine's tree (gateway | monads | namespaces), drawn as its own pane out of the brand's icon:
   * paths and walks are then relative to it (BranchPanes), and its expressions read `namespaces.localhost`.
   */
  root?: string;
}

export default function NetgetBranch({ machine, path, onPath, walks, onToggle, onWalks, leafOnly = false, root }: NetgetBranchProps) {
  const full = (rel: readonly string[]) => (root ? [root, ...rel] : [...rel]);
  const toggle = onToggle ?? (onWalks && walks ? (node: string[]) => { const next = toggleWalk(walks, node); onWalks(next.walks); onPath(next.path); } : undefined);
  const adapter: BranchAdapter = {
    branch: root ?? 'netget',
    nodeIdPrefix: root ? 'netget.tree.' + root : 'netget.tree',
    // a monad of the mesh is drawn as its orb (the monad.ai orb, the same one the Monad surface shows)
    children: (rel) => netgetTreeChildren(machine, full(rel)).map((n): LevelNode => ({ id: n.id, label: n.label, kind: n.kind, status: n.status, tone: n.tone,
      icon: n.icon === 'orb' ? <MonadOrbIcon fontSize={16} healthy={n.orb ?? null} label={n.id} data-netget-orb={n.orb === true ? 'running' : n.orb === false ? 'stopped' : 'unknown'} /> : n.icon })),
    leaf: (rel) => {
      const at = full(rel);
      const leaf = netgetTreeLeaf(machine, at);
      if (!leaf) return null;
      const orb = at[0] === 'monads' ? netgetTreeChildren(machine, ['monads']).find((n) => n.id === at[1])?.orb ?? null : undefined;
      return (
        <Box data-netget-leaf={at.join('.')} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          {orb !== undefined ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }} data-netget-monad-orb={at[1]}>
              {/* the rail's orb, in a fixed box (48 * 1.5 = 72px): "contained" alone grows to fill its parent */}
              <MonadOrbIcon fontSize={48} healthy={orb} label={at[1]} />
            </Box>
          ) : null}
          {leaf.lines.map((l) => (
            <Box key={l.label} data-netget-line={l.label} sx={{ display: 'grid', gridTemplateColumns: '9rem 1fr', columnGap: 1, alignItems: 'baseline' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{l.label}</Typography>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ ...mono, fontSize: '0.8rem', color: l.tone ? toneColor[l.tone] : 'text.primary', overflowWrap: 'anywhere' }}>{l.value}</Typography>
                {l.source ? <Typography variant="caption" sx={{ ...mono, color: 'text.disabled', fontSize: '0.66rem' }}>{l.source}</Typography> : null}
                {l.label === 'you' && machine.you?.namespace ? <AskYourName /> : null}
              </Box>
            </Box>
          ))}
          {leaf.note ? <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.5 }}>{leaf.note}</Typography> : null}
        </Box>
      );
    },
    accepts: (rel) => {
      const at = full(rel);
      if (at.length === 1 && at[0] === 'namespaces') {
        const names = machine.namespaces.map((n) => n.name);
        return [{ kind: 'name', noun: 'namespace', form: (_done, cancel, name) => <PreviewForm initial={name} preview={(v) => previewNamespace(v, names)} onCancel={cancel} /> }];
      }
      if (at.length === 3 && at[0] === 'namespaces' && at[2] === 'webapps') {
        const ns = machine.namespaces.find((n) => n.name === at[1]);
        // the apps read failed (or never answered): which names are taken is not known, never "none"
        const apps = ns?.branch?.apps && !ns.branch.error ? describeNetgetTree({ root: ns.name, apps: ns.branch.apps }).webApps.map((w) => w.name) : null;
        const claimed = ns?.claim && !('unknown' in ns.claim) ? ns.claim.claimed : undefined;
        return [{ kind: 'name', noun: 'web app', form: (_done, cancel, name) => <PreviewForm initial={name} preview={(v) => previewWebApp(v, at[1], apps, claimed)} onCancel={cancel} /> }];
      }
      return [];
    },
    empty: (rel) => <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.78rem' }} data-netget-empty={full(rel).join('.')}>{netgetTreeEmpty(machine, full(rel))}</Typography>,
  };
  return <BranchLevel adapter={adapter} path={path} onPath={onPath} walks={walks} onToggle={toggle} leafOnly={leafOnly} />;
}
