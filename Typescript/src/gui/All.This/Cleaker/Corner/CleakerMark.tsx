// CleakerMark — the person's QR.me as ONE mark for a bar of a page that already uses .GUI: the badge (QR.me's topbar
// variant scaled to the rail, in its bar cell) and, on click, Cleaker's own panel (CleakerQrMenu: the QR, the whole
// position, QR settings with QR.Position, sign in / out). The same pieces, wired the same way, as the corner
// (CleakerCornerGui's CornerApp), minus what the page already has: its Theme, its bars and its layout. No Shadow DOM:
// on a .GUI page the bars coexist (Roles-and-Territories.md §3) and the mark takes a place in the page's own bar.
//
// What stays with the page: where the mark sits. The page places both marks with placeMarks() from the person's corner
// and passes that corner here with `onMoveTo`; the panel opens beside the mark (`slot`, placeMarks' identity slot).
// What stays with this mark: the namespace (the person's stored choice, else the author's), its probe, the QR's value
// (namespace + at=), the panel and the session it opens through (a cleaker session to that namespace, unless the page
// already provides one).
import React from 'react';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import { Box } from '@/gui/Atoms';
import { panelPositionFor } from './CleakerQrMenu';
import { isMenuBoundsChrome } from './menuSize';
import { CleakerIdentityMenu, CornerQrMenu, CornerSession } from './CleakerCornerGui';
import { BarBrandCell, QrBadge } from '@/gui/Layout/Position/Position';
import {
  cornerEndpoint,
  cornerLabel,
  defaultProbe,
  isNamespaceName,
  pagePlaceUrl,
  positionQrValue,
  resolveCornerNamespace,
  type CleakerCorner,
  type ResolvedNamespace,
} from './cleakerCorner';

const STORE_NAMESPACE = 'cleaker:namespace';
type ProbeState = 'none' | 'checking' | 'ok' | 'off';
const QR_STATUS: Record<ProbeState, 'idle' | 'checking' | 'confirmed' | 'off'> = { none: 'idle', checking: 'checking', ok: 'confirmed', off: 'off' };
const read = (s: Storage | null, k: string) => { try { return s ? s.getItem(k) : null; } catch { return null; } };
const write = (s: Storage | null, k: string, v: string) => { try { s?.setItem(k, v); } catch { /* this page view only */ } };

export type CleakerMarkProps = {
  /**
   * The author's INITIAL namespace (same rule as mountCleaker): omitted, the page's own host as an address; null or ''
   * starts with none. The person's stored choice replaces it.
   */
  namespace?: string | null;
  /** The person's corner for their QR (the page reads it with readQrMePosition and places the marks with it). */
  corner: CleakerCorner;
  /** The person moved their QR from the panel (QR settings › QR.Position). The page writes it and places the marks again. */
  onMoveTo?: (corner: CleakerCorner) => void;
  /** Where the mark sits: placeMarks' identity slot (`top.end`, `top.start`, ...). The panel opens beside it. */
  slot?: string;
  /** The site's brand, so the panel's position grid shows both marks; and the person moving it. */
  brand?: { label: string } | null;
  brandCorner?: CleakerCorner | null;
  onMoveBrand?: (corner: CleakerCorner) => void;
  /** Handle shown with the QR. */
  username?: string;
  storage?: Storage | null;
  probe?: (namespace: string, endpoint: string) => Promise<boolean>;
  'data-gui-node-id'?: string;
};

export default function CleakerMark({
  namespace: authorNamespace,
  corner,
  onMoveTo,
  slot = 'top.end',
  brand = null,
  brandCorner = null,
  onMoveBrand,
  username,
  storage: storageProp,
  probe = defaultProbe,
  'data-gui-node-id': nodeId = 'GUI.window.layout.marks.identity',
}: CleakerMarkProps) {
  const storage = storageProp === undefined ? (typeof localStorage !== 'undefined' ? localStorage : null) : storageProp;
  const page = window.location;
  const pageAddress = pagePlaceUrl(page);
  const [resolved, setResolved] = React.useState<ResolvedNamespace>(() => (
    resolveCornerNamespace({ stored: read(storage, STORE_NAMESPACE), author: authorNamespace, page })
  ));
  const namespace = resolved.namespace;
  const endpoint = cornerEndpoint(resolved, page);
  const [probeState, setProbeState] = React.useState<ProbeState>('none');
  React.useEffect(() => {
    if (!namespace) { setProbeState('none'); return undefined; }
    let live = true;
    setProbeState('checking');
    probe(namespace, endpoint).then((ok) => { if (live) setProbeState(ok ? 'ok' : 'off'); }, () => { if (live) setProbeState('off'); });
    return () => { live = false; };
  }, [namespace, endpoint]);

  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState('');
  const [message, setMessage] = React.useState('');
  const cellRef = React.useRef<HTMLElement>(null);
  const choose = (raw: string) => {
    const next = raw.trim().toLowerCase();
    if (next && !isNamespaceName(next)) { setMessage(`"${raw}" is not a namespace name.`); return; }
    setMessage('');
    write(storage, STORE_NAMESPACE, next);
    setResolved({ namespace: next || null, source: next ? 'declared' : 'none' });
  };

  const label = cornerLabel(namespace, page, resolved.source);
  const value = namespace ? positionQrValue(namespace, pageAddress, endpoint) : pageAddress;
  const statusText = probeState === 'ok' ? `${namespace} answered` : probeState === 'off' ? `${namespace} did not answer` : probeState === 'checking' ? `asking ${namespace}…` : undefined;
  const qrStatus = QR_STATUS[probeState];
  const identityQr = { value, username, status: qrStatus, statusLabel: statusText, perimeterLabel: label, perimeterRootLabel: namespace ?? undefined };
  const close = () => setOpen(false);

  return (
    <CornerSession namespace={namespace} endpoint={endpoint}>
      <BarBrandCell
        ref={cellRef}
        component="button"
        type="button"
        onClick={() => { setOpen((o) => !o); setDraft(namespace ?? ''); }}
        aria-label={`Cleaker: ${label}`}
        aria-expanded={open}
        title={label}
        data-cleaker-qr={value}
        data-gui-node-id={nodeId}
        sx={{ width: 48, height: 48, minWidth: 48, flex: 'none' }}
      >
        <QrBadge {...identityQr} clickFlip={false} hoverFlip={false} cursor="pointer" />
      </BarBrandCell>
      {open && (
        <ClickAwayListener
          onClickAway={(event) => {
            const target = event.target;
            if (cellRef.current && target instanceof Node && cellRef.current.contains(target)) return;
            if (isMenuBoundsChrome(target)) return;
            close();
          }}
        >
          <Box sx={{ position: 'fixed', zIndex: 2147483000, ...panelPositionFor(slot, corner) }} data-cleaker-qr-menu="">
            <CornerQrMenu
              fullPosition={namespace ? `${namespace}${resolved.source === 'address' ? ' (address)' : ''} @ ${pageAddress}` : pageAddress}
              statusText={message || statusText || label}
              showNamespaceForm={!namespace}
              draft={draft}
              onDraftChange={setDraft}
              onUseNamespace={choose}
              corner={corner}
              onMoveTo={(c) => onMoveTo?.(c)}
              onMoveBrand={brand ? onMoveBrand : undefined}
              otherCorner={brand ? brandCorner : null}
              onClose={close}
              layout={{ address: label, brand: brand ?? undefined }}
            >
              <CleakerIdentityMenu
                namespace={namespace}
                endpoint={endpoint}
                username={username}
                qrStatus={qrStatus}
                qr={identityQr}
                onClose={close}
                goRoute={(route) => { if (namespace) window.open(`${endpoint || `https://${namespace}`}${route}`, '_blank', 'noopener'); }}
              />
            </CornerQrMenu>
          </Box>
        </ClickAwayListener>
      )}
    </CornerSession>
  );
}
