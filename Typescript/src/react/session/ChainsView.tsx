// ChainsView.tsx — the chains leaf (me://<ns>/chains, GRO-46): trees, keys as threads, audiences and per-node chains of
// writes, read from the roots this reader has (chainsRead.ts) and built under the privacy rules of chainsModel.ts.
//
// Four cards, each a content section (data-content-section) so the ChildrenTree lists them and hovering lights them:
//   Trees      the git-graph (chainsLayout.ts): one row per node, indented by depth; a lane per shared key in the gutter
//   Keys       every visible claim with its fingerprints, grouped by thread (all visible threads, Sui 2026-12-13)
//   Audiences  sealed values: a lock for a non-member, the formula for a member
//   Chain      the selected node's writes, newest first, each with its attribution badge
// Hand-rolled SVG: no graph library. Internal to the shell: not exported from the package.
import * as React from 'react';
import { useTheme } from '@mui/material/styles';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import { buildChainsModel, type AttributionState, type ChainNode, type ChainsModel, type RootSnapshot, type WriteView } from '../../core/session/chainsModel';
import { readChainsSnapshots } from '../../core/session/chainsRead';
import { layoutChains, ROW_H, GUTTER_PAD } from './chainsLayout';

export const THREAD_COLORS = ['#2a7de1', '#d9822b', '#2e9e6b', '#b04fc4', '#d14b6a', '#3aa6b9'];
const DEFAULT_W = 520;
const MIN_W = 320;

export const BADGE: Record<AttributionState, { glyph: string; label: string }> = {
  verified: { glyph: '●', label: 'signed, verified' },
  attributed: { glyph: '◐', label: 'attributed, not proven (names whoever holds the claim now)' },
  none: { glyph: '○', label: 'no author' },
  failed: { glyph: '✕', label: 'signature does not verify' },
};

export interface ChainsViewProps {
  /** The transports of the roots this reader has: the visited root first, then the signed-in link's, if another. */
  transports: readonly string[];
  /** The identities the reader holds (membership of audiences, "you"). */
  viewerIdentityHashes: readonly string[];
  fetchImpl?: typeof fetch;
  /** Snapshots given directly (stories, tests): no read is made. */
  snapshots?: readonly RootSnapshot[];
  'data-gui-node-id'?: string;
  'data-gui-component'?: string;
}

function agentText(n: ChainNode): string {
  if (!n.agent) return '';
  return 'agent' + (n.agent.form === 'executor' ? ' · executor' : '') + ' (' + n.agent.backing + ')';
}

function Lock({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={'translate(' + x + ',' + (y - 6) + ')'} aria-label="sealed">
      <path d="M2 5 V3.5 a3 3 0 0 1 6 0 V5" fill="none" stroke={color} strokeWidth={1.4} />
      <rect x={0.5} y={5} width={9} height={7} rx={1.5} fill={color} />
    </g>
  );
}

export default function ChainsView(props: ChainsViewProps) {
  const { transports, viewerIdentityHashes, fetchImpl } = props;
  const nodeId = props['data-gui-node-id'] ?? 'GUI.window.layout.content.chains';
  const theme = useTheme();
  const [snapshots, setSnapshots] = React.useState<readonly RootSnapshot[] | null>(props.snapshots ?? null);
  const [loading, setLoading] = React.useState(false);
  const [includeSystem, setIncludeSystem] = React.useState(false);
  const [fullKeys, setFullKeys] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = React.useState<string | null>(null);
  const [hovered, setHovered] = React.useState<string | null>(null);
  const transportsKey = transports.join(' ');
  // the graph is drawn at 1:1 with the card's width (text keeps its size on any column), measured as it resizes
  const graphRef = React.useRef<HTMLDivElement | null>(null);
  const [W, setW] = React.useState(DEFAULT_W);
  React.useEffect(() => {
    const el = graphRef.current;
    if (!el) return undefined;
    const measure = () => { const w = Math.round(el.getBoundingClientRect().width); if (w > 0) setW(Math.max(MIN_W, w)); };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const load = React.useCallback(async (signal?: AbortSignal) => {
    if (props.snapshots) return;
    setLoading(true);
    try {
      const snaps = await readChainsSnapshots(transports, { fetchImpl, signal });
      if (!signal?.aborted) setSnapshots(snaps);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transportsKey, fetchImpl, props.snapshots]);

  React.useEffect(() => {
    const ctl = new AbortController();
    void load(ctl.signal);
    return () => ctl.abort();
  }, [load]);

  const model: ChainsModel | null = React.useMemo(
    () => (snapshots ? buildChainsModel(snapshots, { viewer: { identityHashes: viewerIdentityHashes }, includeSystem }) : null),
    [snapshots, viewerIdentityHashes, includeSystem],
  );
  const layout = React.useMemo(() => (model ? layoutChains(model, collapsed) : null), [model, collapsed]);
  const selectedNode = model && selected ? model.byId[selected] ?? null : null;
  const hoveredThread = model && hovered ? model.byId[hovered]?.claim?.threadId ?? null : null;

  const badgeColor = (s: AttributionState) => (s === 'verified' ? theme.palette.success.main : s === 'failed' ? theme.palette.error.main : s === 'attributed' ? theme.palette.warning.main : theme.palette.text.disabled);
  const muted = theme.palette.text.secondary;
  const cardSx = { border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5, mb: 1.5, textAlign: 'left' as const, bgcolor: 'background.paper' };
  const btnSx = { border: '1px solid', borderColor: 'divider', bgcolor: 'transparent', color: 'text.secondary', font: 'inherit', fontSize: 12, borderRadius: 1, px: 1, py: 0.25, cursor: 'pointer', '&:hover': { color: 'primary.main' } };

  const toggleFold = (id: string) => setCollapsed((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const select = (id: string) => {
    setSelected(id);
    const el = typeof document !== 'undefined' ? document.querySelector('[data-content-section="chain"]') : null;
    (el as any)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };
  const nameOfSigner = (w: WriteView) => (w.signer ? (viewerIdentityHashes.includes(w.signer.identityHash) ? 'you' : w.signer.names[0] || w.signer.fingerprint) : '');

  return (
    <Box data-gui-node-id={nodeId} data-gui-component={props['data-gui-component'] ?? 'Chains'} data-chains-view="" sx={{ width: '100%', boxSizing: 'border-box' }}>
      <Typography component="h1" sx={{ position: 'absolute', width: '1px', height: '1px', margin: '-1px', padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }}>Chains</Typography>

      {/* Trees */}
      <Box data-content-section="trees" data-content-label="Trees" sx={cardSx}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 700 }}>Trees</Typography>
          <Box component="button" type="button" sx={btnSx} onClick={() => setIncludeSystem((v) => !v)} data-chains-system={includeSystem ? 'shown' : 'hidden'}>
            {includeSystem ? 'Hide system rows' : 'System rows' + (model && model.hiddenSystem ? ' (' + model.hiddenSystem + ' hidden)' : '')}
          </Box>
          <Box component="button" type="button" sx={btnSx} onClick={() => void load()} disabled={loading || !!props.snapshots}>{loading ? 'Reading…' : 'Refresh'}</Box>
        </Box>
        <Box ref={graphRef} sx={{ width: '100%' }}>
        {!model || !layout ? (
          <Typography variant="body2" sx={{ color: muted }}>{loading ? 'Reading the ledgers…' : 'Nothing read yet.'}</Typography>
        ) : !model.nodes.length ? (
          <Typography variant="body2" sx={{ color: muted }}>No root answered.</Typography>
        ) : (
          <Box component="svg" role="tree" aria-label="Trees" width={W} height={layout.height} viewBox={'0 0 ' + W + ' ' + layout.height} sx={{ width: '100%', maxWidth: W, height: 'auto', display: 'block', fontFamily: 'inherit' }} data-chains-graph="">
            {layout.lanes.map((l) => {
              const c = THREAD_COLORS[l.color % THREAD_COLORS.length];
              const dim = hoveredThread && hoveredThread !== l.threadId;
              return (
                <g key={l.threadId} data-chains-lane={l.threadId} opacity={dim ? 0.25 : 1}>
                  <line x1={l.x} x2={l.x} y1={l.fromY} y2={l.toY} stroke={c} strokeWidth={hoveredThread === l.threadId ? 3 : 2} strokeLinecap="round" />
                  {l.stops.map((s) => {
                    const row = layout.rows[layout.rowOf[s.nodeId]];
                    return (
                      <g key={s.nodeId}>
                        <line x1={l.x} x2={row.x - 2} y1={s.y} y2={s.y} stroke={c} strokeWidth={1} strokeDasharray="2 2" />
                        <circle cx={l.x} cy={s.y} r={4} fill={c} />
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {layout.rows.map((r) => {
              const n = model.byId[r.nodeId];
              const isSel = selected === n.id;
              const isHover = hovered === n.id;
              const latest = n.writes[0];
              const labelX = r.x + (r.hasChildren ? 12 : 4);
              const weight = n.kind === 'root' ? 700 : n.kind === 'namespace' ? 600 : 400;
              const meta: string[] = [];
              if (n.agent) meta.push(agentText(n));
              if (n.claim?.held) meta.push('you');
              if (n.status === 'unreachable') meta.push('unreachable');
              return (
                <g
                  key={n.id}
                  role="treeitem"
                  tabIndex={0}
                  aria-selected={isSel}
                  aria-label={n.label}
                  data-chains-node={n.address}
                  data-chains-kind={n.kind}
                  data-chains-sealed={n.sealed ? (n.sealed.member ? 'member' : 'locked') : undefined}
                  style={{ cursor: 'pointer', outline: 'none' }}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered(null)}
                  onClick={() => select(n.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(n.id); } if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && r.hasChildren) toggleFold(n.id); }}
                >
                  <rect x={layout.gutter - 4} y={r.y - ROW_H / 2 + 1} width={W - layout.gutter + 2} height={ROW_H - 2} rx={4}
                    fill={isSel ? theme.palette.action.selected : isHover ? theme.palette.action.hover : 'transparent'} />
                  {n.claim && !n.claim.threadId ? <circle cx={layout.gutter - GUTTER_PAD / 2 - 2} cy={r.y} r={3} fill="none" stroke={muted} strokeWidth={1.2} /> : null}
                  {r.hasChildren ? (
                    <text x={r.x} y={r.y + 4} fontSize={10} fill={muted} onClick={(e) => { e.stopPropagation(); toggleFold(n.id); }} data-chains-fold={r.collapsed ? 'folded' : 'open'}>{r.collapsed ? '▸' : '▾'}</text>
                  ) : null}
                  <text x={labelX} y={r.y + 4} fontSize={12.5} fontWeight={weight} fill={n.status === 'unreachable' ? muted : theme.palette.text.primary}>
                    {n.label}
                    {n.claim ? <tspan fill={muted} fontSize={10.5} fontWeight={400}>{'  ' + (fullKeys ? n.claim.identityHash : n.claim.fingerprint)}</tspan> : null}
                  </text>
                  {n.sealed ? <Lock x={W - 92} y={r.y} color={n.sealed.member ? theme.palette.primary.main : muted} /> : null}
                  <text x={W - 98 - (n.sealed ? 4 : -12)} y={r.y + 4} fontSize={10.5} fill={muted} textAnchor="end">{meta.join(' · ')}</text>
                  {n.writes.length ? <text x={W - 22} y={r.y + 4} fontSize={10.5} fill={muted} textAnchor="end">{String(n.writes.length)}</text> : null}
                  {latest ? <text x={W - 8} y={r.y + 4} fontSize={11} fill={badgeColor(latest.state)} textAnchor="end" data-chains-badge={latest.state}>{BADGE[latest.state].glyph}</text> : null}
                </g>
              );
            })}
          </Box>
        )}
        </Box>
      </Box>

      {/* Keys */}
      <Box data-content-section="keys" data-content-label="Keys" sx={cardSx}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 700 }}>Keys</Typography>
          <Box component="button" type="button" sx={btnSx} onClick={() => setFullKeys((v) => !v)}>{fullKeys ? 'Fingerprints' : 'Full keys'}</Box>
        </Box>
        {model ? (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {model.nodes.filter((n) => n.claim).map((n) => {
              const t = n.claim!.threadId ? model.threads.find((x) => x.id === n.claim!.threadId) : null;
              return (
                <Box component="li" key={n.id} data-chains-claim={n.namespace} data-chains-thread={t ? t.id : undefined}
                  onPointerEnter={() => setHovered(n.id)} onPointerLeave={() => setHovered(null)}
                  sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.25, fontSize: 12.5 }}>
                  <Box component="span" sx={{ width: 10, height: 10, borderRadius: '50%', flex: 'none', bgcolor: t ? THREAD_COLORS[t.color % THREAD_COLORS.length] : 'transparent', border: t ? 'none' : '1px solid', borderColor: 'text.disabled' }} />
                  <Box component="span" sx={{ fontWeight: 600 }}>{n.namespace}</Box>
                  <Box component="span" sx={{ color: 'text.secondary', fontFamily: 'monospace', fontSize: 11, wordBreak: 'break-all' }}>
                    {fullKeys ? n.claim!.publicKey.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '') : 'id ' + n.claim!.fingerprint + ' · key ' + n.claim!.keyFingerprint}
                  </Box>
                  {t ? <Box component="span" sx={{ color: 'text.secondary', fontSize: 11 }}>{'same ' + (t.via === 'identityHash' ? 'identity' : 'key') + ' as ' + t.namespaces.filter((x) => x !== n.namespace).join(', ')}</Box> : null}
                  {n.claim!.held ? <Box component="span" sx={{ color: 'primary.main', fontSize: 11 }}>you</Box> : null}
                </Box>
              );
            })}
            {!model.nodes.some((n) => n.claim) ? <Typography variant="body2" sx={{ color: muted }}>No claims in the trees you can read.</Typography> : null}
          </Box>
        ) : null}
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: muted }}>
          A thread joins claims, under any root you can read, that share a public key or an identity. The root is not part of the key's derivation: the same name and secret claim with the same key everywhere.
        </Typography>
      </Box>

      {/* Audiences */}
      <Box data-content-section="audiences" data-content-label="Audiences" sx={cardSx}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Audiences</Typography>
        {model && model.audiences.length ? (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {model.audiences.map((a) => (
              <Box component="li" key={a.nodeId} data-chains-audience={a.sealed.member ? 'member' : 'locked'} sx={{ py: 0.5, fontSize: 12.5, cursor: 'pointer' }} onClick={() => select(a.nodeId)}>
                <Box component="span" sx={{ fontWeight: 600 }}>{'🔒 ' + a.namespace + (a.path ? ' / ' + a.path : '')}</Box>
                {a.sealed.member ? (
                  <Box component="span" sx={{ display: 'block', color: 'text.secondary', fontFamily: 'monospace', fontSize: 11.5 }}>
                    {a.sealed.formula + (a.sealed.epoch ? ' · epoch ' + a.sealed.epoch : '') + (a.sealed.canOpen ? ' · you can open it' : ' · you open it together with others')}
                  </Box>
                ) : null}
              </Box>
            ))}
          </Box>
        ) : (
          <Typography variant="body2" sx={{ color: muted }}>No sealed values in the trees you can read.</Typography>
        )}
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: muted }}>
          Who can open a sealed value is shown only to its audience; anyone else sees the lock.
        </Typography>
      </Box>

      {/* Chain */}
      <Box data-content-section="chain" data-content-label="Chain" sx={cardSx}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>Chain</Typography>
        {!selectedNode ? (
          <Typography variant="body2" sx={{ color: muted }}>Choose a node in Trees to see its writes.</Typography>
        ) : (
          <Box data-chains-chain={selectedNode.address}>
            <Typography variant="body2" sx={{ fontFamily: 'monospace', fontSize: 12, mb: 0.5, wordBreak: 'break-all' }}>{selectedNode.address}</Typography>
            {selectedNode.agent ? (
              <Typography variant="caption" sx={{ display: 'block', color: muted, mb: 0.5 }}>
                {selectedNode.agent.form === 'claim'
                  ? 'Agent "' + selectedNode.agent.name + '" with its own claim: ' + (selectedNode.agent.backing === 'signed' ? 'its record is signed by that claim.' : 'declared by its record, not proven.')
                  : 'Agent "' + selectedNode.agent.name + '" as an executor under its owner: ' + (selectedNode.agent.backing === 'grant' ? 'writes here were accepted under a grant.' : 'declared by the branch name, no grant seen.')}
              </Typography>
            ) : null}
            <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {selectedNode.writes.slice(0, 50).map((w) => (
                <Box component="li" key={w.memoryHash + ':' + w.timestamp + ':' + w.path} data-chains-write={w.state} sx={{ display: 'flex', gap: 1, py: 0.375, fontSize: 12, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Box component="span" title={BADGE[w.state].label} sx={{ color: badgeColor(w.state), flex: 'none', width: 12 }}>{BADGE[w.state].glyph}</Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Box component="span" sx={{ fontWeight: 600 }}>{(w.namespace !== selectedNode.namespace ? w.namespace + ' / ' : '') + (w.path || '(root)')}</Box>
                      <Box component="span" sx={{ color: 'text.secondary' }}>{new Date(w.timestamp).toLocaleString()}</Box>
                    </Box>
                    <Box sx={{ color: 'text.secondary', fontSize: 11.5 }}>
                      {w.state === 'verified'
                        ? (w.actor === 'executor'
                          ? 'executor key ' + (w.signer ? w.signer.fingerprint : '') + ' under grant ' + String(w.grant) + ', authorized by ' + w.namespace
                          : 'signed by ' + nameOfSigner(w))
                        : w.state === 'failed'
                          ? 'signature kept but does not verify' + (w.reason ? ' (' + w.reason + ')' : '')
                          : w.state === 'attributed'
                            ? 'no signature kept · claim now: ' + nameOfSigner(w)
                            : 'no author'}
                      {w.sealed ? ' · sealed' : w.preview ? ' · ' + w.preview : ''}
                    </Box>
                  </Box>
                </Box>
              ))}
              {!selectedNode.writes.length ? <Typography variant="body2" sx={{ color: muted }}>No writes you can read here.</Typography> : null}
            </Box>
          </Box>
        )}
        <Typography variant="caption" sx={{ display: 'block', mt: 1, color: muted }}>
          {'● signed, verified · ◐ attributed, not proven · ○ no author · ✕ does not verify. Only the rows you can read are listed; nothing is inferred from what is not there.'}
        </Typography>
      </Box>
    </Box>
  );
}
