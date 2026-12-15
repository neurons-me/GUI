// CleakerMark — the person's QR.me as ONE mark for a bar of a page that already uses .GUI: the badge (QR.me's topbar
// variant scaled to the rail, in its bar cell) and, on click, Cleaker's own panel (CleakerQrMenu: the QR, the whole
// position, QR settings with QR.Position, sign in / out). The same pieces, wired the same way, as the corner
// (CleakerCornerGui's CornerApp), minus what the page already has: its Theme, its bars and its layout. No Shadow DOM:
// on a .GUI page the bars coexist (Roles-and-Territories.md §3) and the mark takes a place in the page's own bar.
//
// What stays with the page: where the mark sits. The page places both marks with placeMarks() from the person's corner
// and passes that corner here with `onMoveTo`; the panel opens beside the mark (`slot`, placeMarks' identity slot).
// A page may draw the mark itself (`trigger`): e.g. a large QR.me on a card in its content. The panel is the same and
// opens over that element instead of beside a bar slot.
//
// What stays with this mark: the namespace (the person's stored choice, else the author's), its probe, the QR's value
// (namespace + at=), the panel and the session it opens through (a cleaker session to that namespace, unless the page
// already provides one).
import React from 'react';
import { createPortal } from 'react-dom';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import { Box } from '@/gui/Atoms';
import { morphRectOf, panelPositionFor } from './CleakerQrMenu';
import { prefersReducedMotion } from '@/gui/Theme/motion';
import { isMenuBoundsChrome, opticalCenterBox, readVisibleViewport, centerPad } from './menuSize';
import { CleakerIdentityMenu, CornerQrMenu, CornerSession } from './CleakerCornerGui';
import type { CleakerExtensionActionProps } from './CleakerExtensionAction';
import { useCornerNamespace, type CornerProbeState } from './useCornerNamespace';
import { BarBrandCell, QrBadge } from '@/gui/Layout/Position/Position';
import { NamespaceRoutePanel } from '@/gui/Layout/Position/NamespaceRoute';
import {
  cornerEndpoint,
  cornerLabel,
  defaultProbe,
  isNamespaceName,
  pagePlaceUrl,
  positionQrValue,
  type CleakerCorner,
} from './cleakerCorner';

const STORE_NAMESPACE = 'cleaker:namespace';
const QR_STATUS: Record<CornerProbeState, 'idle' | 'checking' | 'confirmed' | 'off'> = { none: 'idle', checking: 'checking', ok: 'confirmed', off: 'off' };
const write = (s: Storage | null, k: string, v: string) => { try { s?.setItem(k, v); } catch { /* this page view only */ } };

/** What a page-drawn trigger gets: put `ref` on the element and call `toggle` on click. */
export type CleakerMarkTrigger = {
  ref: React.RefObject<HTMLElement>;
  open: boolean;
  toggle: () => void;
  /** "cleaker.me @ page" -- for title / aria-label. */
  label: string;
  /** The QR's value and props, as the badge draws them. */
  value: string;
  qr: { value: string; username?: string; status: 'idle' | 'checking' | 'confirmed' | 'off'; statusLabel?: string; perimeterLabel: string; perimeterRootLabel?: string };
};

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
  /**
   * Draw the mark yourself instead of the bar badge (a QR.me on a card, say). The panel then opens over that element,
   * its QR on the element's centre, kept inside the window.
   */
  /** Optional square size in px (defaults to the 48px bar cell + RAIL_BADGE_SIZE QR). */
  size?: number;
  /** Where the opened panel sits when using `trigger` ('anchor' over the trigger, or 'center' in the viewport). */
  placement?: 'anchor' | 'center';
  /** Notifies the host when the QR.me panel opens or closes (e.g. so a card can swap into the panel). */
  onOpenChange?: (open: boolean) => void;
  /**
   * The element the panel grows out of (a card on the page, say). With it, the panel opens as one continuous morph
   * from this element's live box and radius to the panel (MOTION_CARD), and closes back into it before unmounting;
   * `onOpenChange(false)` fires only once the panel is back in place, so the host can show the element again with
   * no jump. Without it (bars, corners), opening and closing are as before.
   */
  originRef?: React.RefObject<HTMLElement | null>;
  /** The panel's surface: `solid` (default) or the theme-reactive `glass` (glassSurface), to match a glass origin. */
  surface?: 'solid' | 'glass';
  trigger?: (t: CleakerMarkTrigger) => React.ReactNode;
  /**
   * The cleaker browser extension: the panel asks whether it is installed (chrome.runtime, the extension's id) and, if not,
   * offers "Instalar cleaker" -- a link to `installUrl` (default: the extension's README; the Chrome Web Store once published).
   * `false` turns it off. Nothing is shown once the extension is detected.
   */
  extension?: CleakerExtensionActionProps | false;
  'data-gui-node-id'?: string;
};

// the panel's resting width (CleakerQrMenu's 17rem minimum), to centre it on a page-drawn trigger before it measures itself
const PANEL_REST_W = 272;
function overTrigger(el: HTMLElement | null): Record<string, number> | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const left = Math.max(8, Math.min(vw - PANEL_REST_W - 8, r.left + r.width / 2 - PANEL_REST_W / 2));
  return { top: Math.max(8, r.top), left };
}

const PANEL_REST_H = 288;
// Where the centred panel rests before CleakerQrMenu measures it (placement="center"): the optical centre of the
// visible viewport, the same formula CleakerQrMenu keeps reactively afterwards, so the first paint is already there.
function centeredInViewport(): Record<string, number> {
  const vp = readVisibleViewport();
  const pad = centerPad(vp.width);
  const w = Math.min(PANEL_REST_W, Math.max(0, vp.width - pad * 2));
  const h = Math.min(PANEL_REST_H, Math.max(0, vp.height - pad * 2));
  const { left, top } = opticalCenterBox({ w, h }, vp, pad);
  return { top, left };
}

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
  size,
  placement = 'anchor',
  onOpenChange,
  originRef,
  surface = 'solid',
  trigger,
  extension,
  'data-gui-node-id': nodeId = 'GUI.window.layout.marks.identity',
}: CleakerMarkProps) {
  const storage = storageProp === undefined ? (typeof localStorage !== 'undefined' ? localStorage : null) : storageProp;
  const page = window.location;
  const pageAddress = pagePlaceUrl(page);
  // the first candidate that answers (the person's choice, else the author's, then the page's host)
  const { resolved, probeState, setResolved } = useCornerNamespace({ storage, author: authorNamespace, page, probe });
  const namespace = resolved.namespace;
  const endpoint = cornerEndpoint(resolved, page);

  const [open, setOpen] = React.useState(false);
  const [over, setOver] = React.useState<Record<string, number> | null>(null);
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
  const openRef = React.useRef(false);
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const setPanelOpen = React.useCallback((value: boolean) => {
    if (value === openRef.current) return;
    openRef.current = value;
    setOpen(value);
    onOpenChangeRef.current?.(value);
  }, []);
  // Closing back into the origin: the panel runs its exit first, then reports onExited (CleakerQrMenu).
  const [closing, setClosing] = React.useState(false);
  const closingRef = React.useRef(false);
  const morphFrom = React.useCallback(() => morphRectOf(originRef?.current ?? null), [originRef]);
  const morphs = Boolean(originRef);
  const close = () => {
    if (!openRef.current || closingRef.current) return;
    if (morphs && originRef?.current && !prefersReducedMotion()) {
      closingRef.current = true;
      setClosing(true);
      return;
    }
    setPanelOpen(false);
  };
  const onExited = React.useCallback(() => {
    closingRef.current = false;
    setClosing(false);
    setPanelOpen(false);
  }, [setPanelOpen]);
  // A route of the namespace (wallet, profile, …) opens over the page, as in the corner (CleakerCornerGui): never a new tab.
  const [openRoute, setOpenRoute] = React.useState<string | null>(null);
  const goRoute = React.useCallback((route: string) => setOpenRoute(route), []);
  const closeRoute = React.useCallback(() => setOpenRoute(null), []);
  const toggle = () => {
    if (openRef.current) { close(); return; }
    setDraft(namespace ?? '');
    if (placement === 'center') setOver(centeredInViewport());
    else if (trigger) setOver(overTrigger(cellRef.current));
    closingRef.current = false;
    setClosing(false);
    setPanelOpen(true);
  };
  const position = (placement === 'center' || trigger) && over ? over : panelPositionFor(slot, corner);
  // a page-drawn trigger may sit in a transformed / clipped box (a card): the panel goes to <body>, so `fixed` is the window's
  const portal = (node: React.ReactElement) => (trigger && typeof document !== 'undefined' ? createPortal(node, document.body) : node);

  return (
    <CornerSession namespace={namespace} endpoint={endpoint}>
      {trigger ? trigger({ ref: cellRef, open, toggle, label, value, qr: identityQr }) : (
      <BarBrandCell
        ref={cellRef}
        component="button"
        type="button"
        onClick={toggle}
        aria-label={`Cleaker: ${label}`}
        aria-expanded={open}
        title={label}
        data-cleaker-qr={value}
        data-gui-node-id={nodeId}
        sx={{ width: size ?? 48, height: size ?? 48, minWidth: size ?? 48, ...(size ? { p: 0 } : {}), flex: 'none' }}
      >
        <QrBadge {...identityQr} {...(size ? { size } : {})} clickFlip={false} hoverFlip={false} cursor="pointer" />
      </BarBrandCell>
      )}
      {open && portal(
        <ClickAwayListener
          onClickAway={(event) => {
            const target = event.target;
            if (cellRef.current && target instanceof Node && cellRef.current.contains(target)) return;
            if (isMenuBoundsChrome(target)) return;
            close();
          }}
        >
          <Box sx={{ position: 'fixed', zIndex: 2147483000, ...position }} data-cleaker-qr-menu="">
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
              surface={surface}
              placement={placement === 'center' ? 'center' : 'menu'}
              morphFrom={morphs ? morphFrom : undefined}
              closing={closing}
              onExited={onExited}
            >
              <CleakerIdentityMenu
                namespace={namespace}
                endpoint={endpoint}
                username={username}
                qrStatus={qrStatus}
                qr={identityQr}
                onClose={close}
                goRoute={goRoute}
                extension={extension}
              />
            </CornerQrMenu>
          </Box>
        </ClickAwayListener>,
      )}
      {/* fixed between the page's bars; to <body>, so no transformed/clipped bar cell can move or clip it */}
      {openRoute && typeof document !== 'undefined' && createPortal(
        <NamespaceRoutePanel
          route={openRoute}
          namespace={namespace}
          endpoint={endpoint}
          go={goRoute}
          onClose={closeRoute}
        />,
        document.body,
      )}
    </CornerSession>
  );
}
