// SiteIntersectionPanes.tsx -- the QR's tree on someone else's site: the intersection of you and the site
// (Site-Intersection.md). Its entries replace the home's (Keys, Wallet, Profile, Contacts) on a site; its panes open
// beside the QR and keep their state in memory, never in the site's URL; the site's code asks through useAskMe() and a
// line joins the site's mark to your Asks while an ask waits.
import * as React from 'react';
import { Box, Button, Radio, TextField, Typography } from '@mui/material';
import BranchPanes, { type BranchPane } from '@/gui/Layout/BranchPanes/BranchPanes';
import type { QrCapsuleItem } from '@/gui/All.This/Cleaker/Corner/QrCapsule';
import type { MarkCorner } from '@/gui/Layout/Position/placeMarks';
import {
  INTERSECTION_ENTRIES, INTERSECTION_INITIAL, chosenValue, givenAsks, intersectionNext, isGrantableValue, neverAskable, pendingAsks, readForShare,
  type IntersectionEntryId, type OwnRead, type ShareChoice, type SiteAsk,
} from './siteIntersection';

export type AskAnswer = { granted: boolean; value?: unknown; refused?: string };
export type AskMe = (path: string, why: string) => Promise<AskAnswer>;

const NO_ASK: AskMe = async () => ({ granted: false, refused: 'no signed-in namespace on this page' });
export const SiteAskContext = React.createContext<AskMe>(NO_ASK);
/** A site's code asks the visitor's namespace for one path; the visitor allows or denies it at their end. */
export function useAskMe(): AskMe { return React.useContext(SiteAskContext); }
/** What the visitor has given this site in this visit, by path (only what they allowed; taken back = gone). */
export const SiteGivenContext = React.createContext<Readonly<Record<string, { value: unknown }>>>({});
export function useGiven(path: string): { value: unknown } | null { return React.useContext(SiteGivenContext)[path] ?? null; }

const TONES: Record<IntersectionEntryId, 'primary' | 'secondary' | 'info' | 'success'> = { here: 'primary', asks: 'secondary', given: 'success', home: 'info' };
const itemAnchor = (id: string) => '[data-gui-node-id="GUI.window.layout.marks.identity.capsule"] [data-qr-capsule-item="' + id + '"]';

export function useSiteIntersection({ enabled, ownNamespace, siteLabel, sitePlace, homeHref, readOwn }: {
  enabled: boolean;
  ownNamespace: string;
  siteLabel: string;
  sitePlace: string;
  homeHref: string | null;
  readOwn: ((path: string) => Promise<unknown>) | null;
}) {
  const [state, dispatch] = React.useReducer(intersectionNext, INTERSECTION_INITIAL);
  const [open, setOpen] = React.useState<IntersectionEntryId[]>([]);
  const toggle = React.useCallback((id: IntersectionEntryId) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])), []);
  // the promise each pending path answers
  const waiting = React.useRef(new Map<string, (a: AskAnswer) => void>());
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const ask: AskMe = React.useCallback((path, why) => {
    if (!enabled) return NO_ASK(path, why);
    const refused = neverAskable(path);
    if (refused) return Promise.resolve({ granted: false, refused: 'never asked: ' + refused });
    return new Promise<AskAnswer>((resolve) => {
      const prev = waiting.current.get(path);
      waiting.current.set(path, (a) => { prev?.(a); resolve(a); });
      dispatch({ type: 'ask', path, why });
      setOpen((o) => (o.includes('asks') ? o : [...o, 'asks']));
    });
  }, [enabled]);

  const answer = (a: SiteAsk, out: AskAnswer) => {
    const r = waiting.current.get(a.path);
    waiting.current.delete(a.path);
    r?.(out);
  };
  // the person shares the value they chose (never a value nobody chose: a failed read is not a grant)
  const share = (a: SiteAsk, value: string) => {
    // the same test the reducer applies: a blank value is not a grant, and the site hears nothing while the ask waits
    if (!isGrantableValue(value)) return;
    dispatch({ type: 'grant', id: a.id, value });
    answer(a, { granted: true, value });
  };
  const deny = (a: SiteAsk) => { dispatch({ type: 'deny', id: a.id }); answer(a, { granted: false }); };

  // signing out, or another namespace signing in, answers what was waiting and forgets everything of the last one
  // (pending asks, what was given), even while this component stays mounted
  const who = enabled ? ownNamespace || 'signed-in' : '';
  React.useEffect(() => {
    for (const r of waiting.current.values()) r({ granted: false, refused: who ? 'another namespace signed in' : 'signed out' });
    waiting.current.clear();
    dispatch({ type: 'reset' });
    setOpen([]);
  }, [who]);

  const pending = pendingAsks(state);
  const given = givenAsks(state);
  const entries: QrCapsuleItem[] = enabled
    ? INTERSECTION_ENTRIES.map((e) => ({
        id: e.id, icon: e.icon,
        label: e.id === 'asks' && pending.length ? `${e.label} (${pending.length})` : e.label,
        active: open.includes(e.id), onSelect: () => toggle(e.id),
      }))
    : [];

  const row = (k: string, v: React.ReactNode) => (
    <Box key={k} sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 2, py: 0.5, fontSize: '0.85rem' }}>
      <Box sx={{ color: 'text.secondary' }}>{k}</Box><Box sx={{ fontFamily: 'ui-monospace, Menlo, monospace', wordBreak: 'break-word' }}>{v}</Box>
    </Box>
  );
  const muted = (t: React.ReactNode) => <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>{t}</Typography>;
  const contentOf = (id: IntersectionEntryId): React.ReactNode => {
    if (id === 'here') return <Box>{row('you', ownNamespace || 'signed in')}{row('on', sitePlace || siteLabel)}{muted(`This is what ${siteLabel} and you share. Your keys, wallet and profile stay in your namespace.`)}</Box>;
    if (id === 'asks') {
      if (!state.asks.length) return muted(`${siteLabel} has asked you for nothing.`);
      return (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {state.asks.slice().reverse().map((a) => (
            <Box key={a.id} data-site-ask={a.path} data-site-ask-status={a.status} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.25 }}>
              <Typography sx={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '0.9rem' }}>{a.path}</Typography>
              {muted(`${siteLabel}: ${a.why}`)}
              {a.status === 'pending'
                ? <ShareChooser key={who + a.id} path={a.path} readOwn={readOwn} onShare={(v) => share(a, v)} onDeny={() => deny(a)} />
                : muted(a.status === 'granted' ? 'shared: ' + String(a.value) : a.status === 'denied' ? 'denied' : 'taken back')}
            </Box>
          ))}
        </Box>
      );
    }
    if (id === 'given') {
      if (!given.length) return muted(`You have given ${siteLabel} nothing in this visit.`);
      return (
        <Box sx={{ display: 'grid', gap: 1 }}>
          {given.map((a) => (
            <Box key={a.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ flex: 1 }}>{row(a.path, String(a.value))}</Box>
              <Button size="small" onClick={() => dispatch({ type: 'takeBack', id: a.id })}>Take back</Button>
            </Box>
          ))}
          {muted('Taking back stops showing it here; what the site already received it keeps.')}
        </Box>
      );
    }
    return (
      <Box>
        {muted('Keys, Wallet, Profile, Contacts and signing in with your secret live in your namespace’s own place, never on a site’s page.')}
        {homeHref ? <Button size="small" sx={{ mt: 1 }} component="a" href={homeHref} target="_blank" rel="noopener noreferrer">Open {ownNamespace || 'my namespace'}</Button> : null}
      </Box>
    );
  };
  const panes: BranchPane[] = open.map((id) => {
    const e = INTERSECTION_ENTRIES.find((x) => x.id === id)!;
    return { id, title: e.label, icon: e.icon, anchor: itemAnchor(id), tone: TONES[id], expression: id, content: contentOf(id) };
  });

  const givenByPath = React.useMemo(() => Object.fromEntries(given.map((a) => [a.path, { value: a.value }])), [given.map((a) => a.id + ':' + String(a.value)).join('|')]);
  return { ask, given: givenByPath, entries, panes, pending: pending.length, close: (id: string) => setOpen((o) => o.filter((x) => x !== id)) };
}

/**
 * "Do you allow it? Which one?" — the value your namespace holds there, or another one you type.
 * Nothing is read from your namespace until you choose "My namespace": typing an alias never reads your name.
 */
export function ShareChooser({ path, readOwn, onShare, onDeny }: {
  path: string; readOwn: ((path: string) => Promise<unknown>) | null; onShare: (value: string) => void; onDeny: () => void;
}) {
  const [read, setRead] = React.useState<OwnRead | null>(null);
  const [reading, setReading] = React.useState(false);
  const [choice, setChoice] = React.useState<ShareChoice | null>(null);
  const [typed, setTyped] = React.useState('');
  const live = React.useRef(true);
  // set on every mount: React's dev double-mount runs the cleanup once and mounts again
  React.useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const chooseOwn = () => {
    setChoice('own');
    if (read || reading) return;
    setReading(true);
    void readForShare(readOwn, path).then((r) => { if (live.current) { setRead(r); setReading(false); } });
  };
  const own = chosenValue('own', read, '');
  const out = chosenValue(choice, read, typed);
  const ownLabel = !read ? (reading ? ' — reading…' : ' — read it from your namespace') : own.ok ? null : ' — ' + own.reason;
  const line = { display: 'flex', alignItems: 'center', gap: 0.5, fontSize: '0.85rem' } as const;
  const mono = { fontFamily: 'ui-monospace, Menlo, monospace' } as const;
  return (
    <Box data-share-chooser={path} sx={{ mt: 1, display: 'grid', gap: 0.5 }}>
      <Box sx={line}>
        <Radio size="small" checked={choice === 'own'} disabled={Boolean(read) && !own.ok} onChange={chooseOwn} inputProps={{ 'aria-label': 'The value in my namespace' }} sx={{ p: 0.5 }} />
        <Box sx={{ color: !read || own.ok ? 'text.primary' : 'text.secondary' }}>
          My namespace{own.ok ? <>: <Box component="span" sx={mono}>{own.value}</Box></> : ownLabel}
        </Box>
      </Box>
      <Box sx={line}>
        <Radio size="small" checked={choice === 'other'} onChange={() => setChoice('other')} inputProps={{ 'aria-label': 'Another value' }} sx={{ p: 0.5 }} />
        <TextField size="small" variant="standard" placeholder="another value (an alias…)" value={typed}
          onFocus={() => setChoice('other')} onChange={(e) => { setChoice('other'); setTyped(e.target.value); }}
          inputProps={{ 'aria-label': 'Value to share', style: { ...mono, fontSize: '0.85rem' } }} sx={{ flex: 1 }} />
      </Box>
      <Box sx={{ display: 'flex', gap: 1, mt: 0.5, alignItems: 'center' }}>
        <Button size="small" variant="contained" disabled={!out.ok} onClick={() => { if (out.ok) onShare(out.value); }}>Share</Button>
        <Button size="small" onClick={onDeny}>Deny</Button>
        {!out.ok && choice ? <Typography variant="caption" sx={{ color: 'text.secondary' }}>{out.reason}</Typography> : null}
      </Box>
    </Box>
  );
}

/** The intersection's panes, beside the QR on its half of the screen (never over the site's tree). */
export function SiteIntersectionPanes({ panes, corner, onClose }: { panes: BranchPane[]; corner: MarkCorner; onClose: (id: string) => void }) {
  if (!panes.length) return null;
  const right = corner.endsWith('right');
  const bottom = corner.startsWith('bottom');
  return (
    <Box data-gui-node-id="GUI.window.layout.intersection" data-gui-component="intersection"
      sx={{ position: 'fixed', zIndex: (t: any) => (t.zIndex?.appBar ?? 1100) - 1, width: 'min(420px, 40vw)', overflowY: 'auto',
        [right ? 'right' : 'left']: 88, [bottom ? 'bottom' : 'top']: 72, maxHeight: 'calc(100vh - 144px)', display: 'flex', flexDirection: 'column', justifyContent: bottom ? 'flex-end' : 'flex-start' }}>
      <BranchPanes nodeId="GUI.window.layout.intersection.panes" panes={panes} onClose={onClose} />
    </Box>
  );
}

/** While the site waits for an answer: a line from the site's mark to your Asks. */
export function AskLine({ from, active }: { from: React.RefObject<HTMLElement | null>; active: boolean }) {
  const [pts, setPts] = React.useState<null | { x1: number; y1: number; x2: number; y2: number }>(null);
  React.useEffect(() => {
    if (!active) { setPts(null); return undefined; }
    let raf = 0;
    const tick = () => {
      const a = from.current?.getBoundingClientRect();
      const b = document.querySelector(itemAnchor('asks'))?.getBoundingClientRect();
      const next = a && b && a.width && b.width ? { x1: a.left + a.width / 2, y1: a.top + a.height / 2, x2: b.left + b.width / 2, y2: b.top + b.height / 2 } : null;
      setPts((p) => (p && next && Math.abs(p.x1 - next.x1) + Math.abs(p.y1 - next.y1) + Math.abs(p.x2 - next.x2) + Math.abs(p.y2 - next.y2) < 1 ? p : next));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, from]);
  if (!pts) return null;
  // a bend toward the screen's inside, so the line does not run over either column of icons
  const bend = Math.min(pts.x1, pts.x2) - 56;
  return (
    <Box component="svg" aria-hidden data-gui-node-id="GUI.window.layout.intersection.askLine"
      sx={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: (t: any) => (t.zIndex?.appBar ?? 1100) + 1, color: 'secondary.main' }}>
      <path d={`M ${pts.x1} ${pts.y1} C ${bend} ${pts.y1}, ${bend} ${pts.y2}, ${pts.x2} ${pts.y2}`} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="5 5" />
    </Box>
  );
}
