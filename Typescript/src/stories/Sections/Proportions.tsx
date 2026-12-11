// Live specimens for "Getting Started/Proportions & Ergonomics" (Proportions.mdx). Every measure is imported from
// harmony.ts, never written here: the page shows the scale by using it. Where a size is the theme's, it is read back
// from the browser (getComputedStyle), so the page reports what renders, not what was meant.
import * as React from 'react';
import TextField from '@mui/material/TextField';
import { Box, Typography } from '@/gui/Atoms';
import QRme from '@/gui/All.This/me/QR/QR.me';
import BackToSignIn from '@/gui/All.This/Cleaker/BackToSignIn';
import Address from '@/gui/Layout/Position/Address';
import { claimErrorText } from '@/gui/All.This/Cleaker/Claim/Claim';
import {
  BAR_WIDE, CARD_COLUMN, CARD_MARGIN, CARD_QR, CARD_QR_EXPANDED, CONTROL_HEIGHT, RADIUS, READING_COLUMN, SECTION_GAP,
  TYPE, px,
} from '@/gui/Theme/harmony';

const FIB = [8, 13, 21, 34, 55, 89, 144, 233, 377, 610] as const;
const USE: Record<number, string> = {
  [CARD_MARGIN]: 'CARD_MARGIN: card margin, all four sides',
  [SECTION_GAP]: 'SECTION_GAP: between sections',
  89: 'smallest orb on the .me hero',
  [CARD_QR]: 'CARD_QR: the QR in every card',
  [CARD_COLUMN]: 'CARD_COLUMN · QR expanded · BAR_WIDE',
  [READING_COLUMN]: 'READING_COLUMN: running text',
};

const panel = {
  border: '1px solid',
  borderColor: 'divider',
  borderRadius: px(RADIUS.card),
  bgcolor: 'background.paper',
  p: px(CARD_MARGIN / 2 + 4),
  my: px(21),
  overflowX: 'auto',
} as const;
const mono = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: px(TYPE.small) } as const;
const label = { ...mono, color: 'text.secondary' } as const;

/** Fibonacci steps as bars, to scale; the named constants marked. */
export function FibonacciScale() {
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.fibonacci">
      {FIB.map((n, i) => (
        <Box key={n} sx={{ display: 'grid', gridTemplateColumns: `${px(34)} 1fr`, alignItems: 'center', gap: px(12), minHeight: px(24) }}>
          <Typography sx={{ ...mono, textAlign: 'right', fontWeight: USE[n] ? 700 : 400 }}>{n}</Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: px(12), minWidth: 0 }}>
            <Box sx={{ width: `${(n / 610) * 55}%`, minWidth: px(2), flex: 'none', height: px(8), borderRadius: px(RADIUS.pill), bgcolor: USE[n] ? 'primary.main' : 'action.disabled' }} />
            <Typography sx={{ ...label, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {USE[n] || (i > 0 ? `${n} / ${FIB[i - 1]} = ${(n / FIB[i - 1]).toFixed(3)}` : '')}
            </Typography>
          </Box>
        </Box>
      ))}
      <Typography sx={{ ...label, mt: px(12) }}>φ = 1.618…  The ratio of neighbours tends to it from step 34 on.</Typography>
    </Box>
  );
}

/** Theme variants, with the size the browser actually computes for each. */
export function TypeScale() {
  const rows: Array<[React.ComponentProps<typeof Typography>['variant'], string, number]> = [
    ['h1', 'h1', TYPE.h1], ['h2', 'h2', TYPE.h2], ['h3', 'h3', TYPE.h3], ['h4', 'h4', TYPE.h4],
    ['body1', 'body1', TYPE.body], ['caption', 'caption · body2 · code', TYPE.small],
  ];
  const refs = React.useRef<Array<HTMLElement | null>>([]);
  const [measured, setMeasured] = React.useState<string[]>([]);
  React.useEffect(() => {
    setMeasured(refs.current.map((el) => (el ? `${parseFloat(getComputedStyle(el).fontSize)}px` : '')));
  }, []);
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.type">
      {rows.map(([variant, name, size], i) => (
        <Box key={name} sx={{ display: 'grid', gridTemplateColumns: `${px(144)} 1fr`, alignItems: 'baseline', gap: px(16), py: px(4) }}>
          <Typography sx={label}>{name} · {size}{measured[i] && measured[i] !== `${size}px` ? ` (renders ${measured[i]})` : ''}</Typography>
          <Typography ref={(el: HTMLElement | null) => { refs.current[i] = el; }} variant={variant} sx={{ m: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            Hello, I am .me
          </Typography>
        </Box>
      ))}
      <Typography sx={{ ...label, mt: px(12) }}>16 × √φⁿ → 12.6 · 16 · 20.4 · 25.9 · 32.9 · 41.9, rounded. Body line height 1.6.</Typography>
    </Box>
  );
}

/** The micro measures: one control height, the touch-target exception, three radii. */
export function ControlsAndRadii() {
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.controls">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: px(16), alignItems: 'flex-end' }}>
        <Box sx={{ width: px(CARD_COLUMN) }}>
          <Typography sx={{ ...label, mb: px(4) }}>field · {CONTROL_HEIGHT}</Typography>
          <TextField size="small" placeholder="Username" fullWidth sx={{ '& .MuiInputBase-root': { height: px(CONTROL_HEIGHT) } }} />
        </Box>
        <Box>
          <Typography sx={{ ...label, mb: px(4) }}>button · {CONTROL_HEIGHT}</Typography>
          <Box component="button" type="button" sx={{ height: px(CONTROL_HEIGHT), px: px(20), border: '1px solid', borderColor: 'primary.main', borderRadius: px(RADIUS.control), bgcolor: 'transparent', color: 'primary.main', fontWeight: 600, cursor: 'pointer' }}>
            Claim
          </Box>
        </Box>
        <Box>
          <Typography sx={{ ...label, mb: px(4) }}>nav row · 44 (touch target)</Typography>
          <Box sx={{ height: px(44), width: px(CARD_COLUMN), display: 'flex', alignItems: 'center', px: px(12), borderRadius: px(RADIUS.control), bgcolor: 'action.hover', boxSizing: 'border-box' }}>
            <Typography variant="body2">Domains</Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: px(16), mt: px(24) }}>
        {([['control', RADIUS.control], ['card', RADIUS.card], ['pill', RADIUS.pill]] as const).map(([name, r]) => (
          <Box key={name} sx={{ textAlign: 'center' }}>
            <Box sx={{ width: px(89), height: px(55), border: '2px solid', borderColor: 'primary.main', borderRadius: px(r) }} />
            <Typography sx={{ ...label, mt: px(4) }}>{name} · {r}</Typography>
          </Box>
        ))}
      </Box>
      <Typography sx={{ ...label, mt: px(12) }}>Fine measures stay on a 4px grid: a 13 or a 21 at that size falls between pixels and blurs an edge.</Typography>
    </Box>
  );
}

/** A card of the QR panel, its measures drawn on it. */
export function CardAnatomy() {
  const [expanded, setExpanded] = React.useState(false);
  const dim = { position: 'absolute', ...label, fontSize: px(TYPE.small), bgcolor: 'background.paper', px: px(4), lineHeight: 1 } as const;
  return (
    <Box className="sb-unstyled" sx={{ ...panel, display: 'flex', justifyContent: 'center' }} data-gui-node-id="Proportions.card">
      <Box sx={{ position: 'relative', p: px(CARD_MARGIN), border: '1px dashed', borderColor: 'primary.main', borderRadius: px(RADIUS.card), display: 'flex', flexDirection: 'column', alignItems: 'center', gap: px(16) }}>
        <Typography sx={{ ...dim, top: px(10), left: '50%', transform: 'translateX(-50%)' }}>{CARD_MARGIN}</Typography>
        <Typography sx={{ ...dim, bottom: px(10), left: '50%', transform: 'translateX(-50%)' }}>{CARD_MARGIN}</Typography>
        <Typography sx={{ ...dim, left: px(6), top: '50%' }}>{CARD_MARGIN}</Typography>
        <Typography sx={{ ...dim, right: px(6), top: '50%' }}>{CARD_MARGIN}</Typography>
        <Box role="button" tabIndex={0} onClick={() => setExpanded((v) => !v)} sx={{ cursor: 'pointer', textAlign: 'center' }}>
          <QRme value="https://neurons-me.github.io/GUI/" diameter={expanded ? CARD_QR_EXPANDED : CARD_QR} hoverFlip={false} clickFlip={false}
            style={{ transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1), height 320ms cubic-bezier(0.22, 1, 0.36, 1)' }} />
          <Typography sx={{ ...label, mt: px(4) }}>QR · {expanded ? `${CARD_QR_EXPANDED} (expanded)` : CARD_QR} · click</Typography>
        </Box>
        <Box sx={{ width: px(CARD_COLUMN), display: 'flex', flexDirection: 'column', gap: px(8) }}>
          <Box sx={{ height: px(CONTROL_HEIGHT), border: '1px solid', borderColor: 'divider', borderRadius: px(RADIUS.control) }} />
          <Box sx={{ height: px(CONTROL_HEIGHT), border: '1px solid', borderColor: 'primary.main', borderRadius: px(RADIUS.control) }} />
          <Typography sx={{ ...label, textAlign: 'center' }}>column {CARD_COLUMN} ≈ φ × {CARD_QR}</Typography>
        </Box>
      </Box>
    </Box>
  );
}

const SAMPLE = 'The same identity opens in any namespace it holds: the name is where you are, the key is who you are. '
  + 'A claim binds a name to a key with a signed proof, and the server keeps only the public half. '
  + 'Reading is a projection of one tree, so what you see depends on who asks and where.';

/** Line length: the readable measure next to the old docs column. */
export function ReadingColumn() {
  // characters a line, measured in the browser (not estimated)
  const refs = React.useRef<Record<number, HTMLElement | null>>({});
  const [cpl, setCpl] = React.useState<Record<number, number>>({});
  React.useEffect(() => {
    const measure = () => {
      const next: Record<number, number> = {};
      for (const [w, el] of Object.entries(refs.current)) {
        if (!el) continue;
        // the column's width over the average width of this text's characters, in the font it renders with
        const cs = getComputedStyle(el);
        const ctx = document.createElement('canvas').getContext('2d');
        if (!ctx) continue;
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const avg = ctx.measureText(SAMPLE).width / SAMPLE.length;
        if (avg > 0) next[Number(w)] = Math.round(el.clientWidth / avg);
      }
      setCpl(next);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.reading">
      {[READING_COLUMN, 860].map((w) => (
        <Box key={w} sx={{ mb: px(21) }}>
          <Typography sx={{ ...label, mb: px(4) }}>
            {w === READING_COLUMN ? `READING_COLUMN ${w}` : `${w} (old docs, figures still may use it)`} {cpl[w] ? ` · ${cpl[w]} characters a line, measured` : ''}
          </Typography>
          <Box sx={{ maxWidth: px(w), borderLeft: '2px solid', borderColor: w === READING_COLUMN ? 'primary.main' : 'divider', pl: px(12) }}>
            <Typography ref={(el: HTMLElement | null) => { refs.current[w] = el; }} variant="body1" sx={{ lineHeight: 1.6 }}>{SAMPLE}</Typography>
          </Box>
        </Box>
      ))}
      <Typography sx={label}>Readable measure: 60–75 characters (Bringhurst, Butterick). Section gap {SECTION_GAP} · side bar {BAR_WIDE}.</Typography>
    </Box>
  );
}

/** The .me hero: its vertical rhythm, and the orb's clamp computed for this window. */
export function HeroRhythm() {
  const [vp, setVp] = React.useState({ w: 0, h: 0 });
  React.useEffect(() => {
    const read = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  const orb = Math.round(Math.min(233, Math.max(89, Math.min(vp.w * 0.3, vp.h * 0.23))));
  const steps: Array<[string, number]> = [['name', 21], ['secret', 13], ['hash', 21], ['caption', 8], ['cards', 34]];
  return (
    <Box className="sb-unstyled" sx={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: px(34), alignItems: 'flex-start' }} data-gui-node-id="Proportions.hero">
      <Box sx={{ width: px(CARD_COLUMN) }}>
        {steps.map(([name, gap]) => (
          <Box key={name}>
            <Box sx={{ height: px(21), borderRadius: px(RADIUS.control), bgcolor: 'action.selected', display: 'flex', alignItems: 'center', px: px(8) }}>
              <Typography sx={mono}>{name}</Typography>
            </Box>
            <Box sx={{ height: px(gap), display: 'flex', alignItems: 'center' }}>
              <Typography sx={{ ...label, fontSize: px(TYPE.small), lineHeight: 1 }}>{gap}</Typography>
            </Box>
          </Box>
        ))}
      </Box>
      <Box sx={{ textAlign: 'center' }}>
        <Box sx={{ width: px(orb), height: px(orb), borderRadius: '50%', border: '2px solid', borderColor: 'primary.main', mx: 'auto', transition: 'width 200ms, height 200ms' }} />
        <Typography sx={{ ...label, mt: px(8) }}>orb {orb}px at {vp.w}×{vp.h}</Typography>
        <Typography sx={label}>clamp(89px, min(30vw, 23svh), 233px)</Typography>
      </Box>
    </Box>
  );
}

/** The forms' ergonomics, with the real pieces. */
export function FormErgonomics() {
  const [backs, setBacks] = React.useState(0);
  const codes = ['NAMESPACE_TAKEN', 'CLAIM_UNCONFIRMED', 'TIMEOUT'];
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.forms">
      <Box sx={{ width: px(CARD_COLUMN + 2 * CARD_MARGIN), maxWidth: '100%', display: 'flex', flexDirection: 'column', gap: px(16) }}>
        <BackToSignIn onClick={() => setBacks((n) => n + 1)} nodeId="Proportions.back" />
        <Typography sx={label}>
          Back: top left, icon + word, its own row. {backs ? `Pressed ${backs}×.` : 'Press it.'}
        </Typography>
        <Typography variant="body2" role="status" sx={{ color: 'text.secondary' }}>
          Still working: the server is slow. Keep this open, your name is confirmed before anything is shown.
        </Typography>
        <Typography sx={label}>After ~3 s a slow request says so, instead of a silent spinner.</Typography>
      </Box>
      <Box component="table" sx={{ mt: px(21), borderCollapse: 'collapse', width: '100%', '& td': { py: px(8), pr: px(16), borderTop: '1px solid', borderColor: 'divider', verticalAlign: 'top' } }}>
        <tbody>
          {codes.map((code) => (
            <tr key={code}>
              <td><Typography sx={mono}>{code}</Typography></td>
              <td><Typography variant="body2" sx={{ color: 'error.main' }}>{claimErrorText({ code })}</Typography></td>
            </tr>
          ))}
        </tbody>
      </Box>
      <Typography sx={{ ...label, mt: px(12) }}>
        The code is for logs, the sentence for people. A lost answer is an unknown outcome: it is confirmed before it is reported.
      </Typography>
    </Box>
  );
}

/** GUI.Address: where you are, as a path; a ▾ beside a part lists its siblings; collapses to "…" when it does not fit. */
export function AddressDemo() {
  const parts = [
    { text: '.me', href: '#me' },
    { text: 'Docs', href: '#docs' },
    { text: 'Syntax', href: '#syntax' },
    { text: 'pointers', fragment: true },
  ];
  const siblings = ['Syntax', 'Axioms', 'Algebra of Contexts', 'Seed'];
  return (
    <Box className="sb-unstyled" sx={panel} data-gui-node-id="Proportions.address">
      {[READING_COLUMN, 377].map((w) => (
        <Box key={w} sx={{ mb: px(16) }}>
          <Typography sx={{ ...label, mb: px(4) }}>{w}px wide</Typography>
          <Box sx={{ width: px(w), maxWidth: '100%', height: px(CONTROL_HEIGHT), display: 'flex', alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: px(RADIUS.control), px: px(8), overflow: 'hidden', boxSizing: 'border-box' }}>
            <Address
              root={{ kind: 'host', text: 'neurons-me.github.io', href: '#root' }}
              parts={parts}
              levelOf={(i) => (i === 2 ? siblings.map((s) => ({ text: s, href: `#${s}`, current: s === 'Syntax' })) : null)}
              onNavigate={() => true}
              data-gui-node-id="Proportions.address.sample"
            />
          </Box>
        </Box>
      ))}
      <Typography sx={label}>Same parts at two widths: the middle collapses to "…", it never wraps. The root and the current page always stay, so below their own width the root has to hide (hideRootBelow, by screen size).</Typography>
    </Box>
  );
}
