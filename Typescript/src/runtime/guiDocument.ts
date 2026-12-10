import documentJson from './GUI.document.json';
import { renderNode } from './renderer';
import type { LeftBarElement } from '@/gui/Layout/Sidebars/LeftBar/LeftBar.types';
import { evaluateRequirement, type CapabilityState, type GuiRequirement } from './capabilities';
import { barId, migrateLegacyGuiDocument } from './guiIds';

/**
 * The GUI's own declaration of itself: a static, JSON-serializable tree
 * (GUI.document.json). It says WHAT parts the GUI has, independent of any
 * runtime -- an app can boot from it alone. Whether a part is currently
 * rendered, and any value bound to it, is resolved later (Layout resolves
 * which bars are on; a connected `.me` kernel resolves values, visibility
 * and authorization). Declaring a part here does not expose anything:
 * visibility/encryption belong to the kernel, never to this file, and no
 * private value may be written into it.
 *
 * Ids are paths (`GUI.window.layout.bars.left`), the same syntax as `me.GUI.window.layout.bars.left`; a
 * node's parent is its path minus the last segment.
 */
export type GuiDocumentNode = {
  /** Human name for this part, declared by the GUI ("Users", "Left bar"). */
  label?: string;
  note?: string;
  /**
   * Name of the component that implements this part -- content.landing
   * (Namespace). Resolved through the registry the app hands to
   * renderGuiDocumentPage; the document never holds the component itself.
   */
  component?: string;
  /** Where a page is served, e.g. "/" (index) or "/users". */
  route?: string;
  /**
   * The layer behind this door that a page cannot work without: `monad` (the .me), `backend` (netget's gateway
   * API) or `both`. A page whose layer is off is replaced, in the shell, by the one panel that says which layer is
   * missing, and its sidebar link is dimmed. A page with no `needs` works on its own.
   */
  needs?: 'monad' | 'backend' | 'both';
  /**
   * An element of a bar (children of `GUI.window.layout.bars.left`): where it navigates and its icon. A part with `to`
   * under a bar is an element of that bar; the bar's own composition (what the namespace adds) layers
   * around these.
   */
  to?: string;
  icon?: string;
  /**
   * What this part needs before it is offered (runtime/capabilities.ts): `'session'` (someone has signed in through the selected
   * link) or `{ capability, whenMissing? }` (the app's resolver says the selected link grants it; `whenMissing` is `hide`, the
   * default, or `disable`). The same declaration gates the link in the bar and the page behind its route. Visibility of DATA is
   * the kernel's; this decides whether a part is offered, and the server still authorizes every request.
   */
  requires?: GuiRequirement;
  /**
   * Where the element sits in the bar: `start` (before what the namespace declares), `default` (a fallback the
   * namespace may override by declaring the same id) or `end` (after). Defaults to `default`.
   */
  placement?: 'start' | 'default' | 'end';
  /**
   * What the part's component is given, declared with the part (JSON values only: text, numbers, routes, flags). A
   * page's content is its child parts with a `component` and their `props`, drawn in the order declared
   * (guiDocumentPartSpecs): changing what a page shows is changing this tree, not the page's code.
   */
  props?: Record<string, unknown>;
  children?: Record<string, GuiDocumentNode>;
};

export type GuiDocument = Record<string, GuiDocumentNode>;

export type GuiDocumentEntry = {
  /** Path, e.g. `GUI.window.layout.bars.left`. */
  id: string;
  /** Last path segment, e.g. `left`. */
  type: string;
  parentId?: string;
  label?: string;
  note?: string;
  component?: string;
  route?: string;
  needs?: 'monad' | 'backend' | 'both';
  to?: string;
  icon?: string;
  requires?: GuiRequirement;
  placement?: 'start' | 'default' | 'end';
  props?: Record<string, unknown>;
  /** Ids of the parts the document declares directly under this one. */
  childIds: string[];
};

export const GUI_DOCUMENT = documentJson as GuiDocument;

export function flattenGuiDocument(doc: GuiDocument = GUI_DOCUMENT): GuiDocumentEntry[] {
  // A document in the previous shape (bars and content directly under the root) is read as the current one.
  doc = migrateLegacyGuiDocument(doc);
  const out: GuiDocumentEntry[] = [];
  const walk = (key: string, node: GuiDocumentNode, parentId?: string) => {
    const id = parentId ? `${parentId}.${key}` : key;
    const childKeys = Object.keys(node.children ?? {});
    out.push({
      id,
      type: key,
      parentId,
      label: node.label,
      note: node.note,
      component: node.component,
      route: node.route,
      needs: node.needs,
      to: node.to,
      icon: node.icon,
      requires: node.requires,
      placement: node.placement,
      props: node.props,
      childIds: childKeys.map((k) => `${id}.${k}`),
    });
    childKeys.forEach((k) => walk(k, node.children![k], id));
  };
  Object.keys(doc).forEach((k) => walk(k, doc[k]));
  return out;
}

export function findGuiDocumentEntry(
  id: string,
  doc: GuiDocument = GUI_DOCUMENT
): GuiDocumentEntry | null {
  return flattenGuiDocument(doc).find((e) => e.id === id) ?? null;
}

/** The declared `props` of a part, or `{}` if it has none. */
export function guiDocumentProps(
  id: string,
  doc: GuiDocument = GUI_DOCUMENT
): Record<string, unknown> {
  return findGuiDocumentEntry(id, doc)?.props ?? {};
}

const BOX_SX_KEYS = ['maxWidth', 'minWidth', 'width', 'height', 'maxHeight', 'minHeight'] as const;

/** Size props of a part, as MUI `sx` (gutter and other non-box keys stay out). */
export function documentBoxSx(
  id: string,
  doc: GuiDocument = GUI_DOCUMENT
): Record<string, unknown> {
  const props = guiDocumentProps(id, doc);
  const sx: Record<string, unknown> = {};
  for (const key of BOX_SX_KEYS) {
    if (props[key] !== undefined) sx[key] = props[key];
  }
  return sx;
}

export type LeftBarLayoutProps = {
  on: boolean;
  view: 'rail' | 'expanded' | 'mobile';
  railWidth: number;
  expandedWidth: number;
};

/** The left bar's declared layout (`props.on`, `view`, `railWidth`, `expandedWidth`). */
export function leftBarLayoutProps(doc: GuiDocument = GUI_DOCUMENT): LeftBarLayoutProps {
  const props = guiDocumentProps(barId('left'), doc);
  const view = props.view;
  return {
    on: props.on === true,
    view: view === 'expanded' || view === 'rail' || view === 'mobile' ? view : 'rail',
    railWidth: typeof props.railWidth === 'number' ? props.railWidth : 72,
    expandedWidth: typeof props.expandedWidth === 'number' ? props.expandedWidth : 233, // BAR_WIDE, Harmony-Inventory.md
  };
}

/** Whether the namespace layout mounts this bar, as the document declares. */
export function barDeclaredOn(
  side: 'top' | 'sticky' | 'left' | 'right' | 'bottom',
  doc: GuiDocument = GUI_DOCUMENT
): boolean {
  return guiDocumentProps(barId(side), doc).on === true;
}

/**
 * Renders a page the document declares, through the SAME renderer mount(spec)
 * uses (renderNode): the document entry becomes a spec node
 * `{ type: <component>, props }`, `type` is resolved through `registry`, and
 * the renderer hands the component its `data-gui-node-id` (the document
 * path) and `data-gui-component`. No second mounting mechanism: what differs
 * from a hand-written <Route element> is only where the "what renders here"
 * decision comes from -- the document, not the JSX.
 *
 * Returns null (and warns) when the id isn't declared, has no `component`, or
 * the registry doesn't know it, rather than rendering something else.
 */
export function renderGuiDocumentPage(
  id: string,
  options: {
    React: any;
    registry: Record<string, any>;
    props?: Record<string, any>;
    doc?: GuiDocument;
  }
): any {
  const entry = findGuiDocumentEntry(id, options.doc);
  if (!entry?.component || !options.registry[entry.component]) {
    // eslint-disable-next-line no-console
    console.warn(`[GUI document] cannot render "${id}": ${!entry ? 'not declared' : !entry.component ? 'no component declared' : `no "${entry.component}" in the registry`}.`);
    return null;
  }
  return renderNode(
    {
      type: entry.component,
      // the page's own declared props (e.g. `partsOf`), then what the shell hands every page
      props: { ...(entry.props ?? {}), ...(options.props ?? {}), 'data-gui-node-id': entry.id },
      provenance: { source: 'document', documentPath: entry.id, note: entry.note },
    },
    { React: options.React, registry: options.registry }
  );
}


/**
 * A page's content, as the document declares it: the parts under `pageId` that have a `component` and are not pages of
 * their own (no `route`), in the order declared, each a spec node `{ type: component, props, children }` with its
 * document path as `data-gui-node-id`; a part's own drawn parts become its children. A part with no `component` is a
 * name for something its parent draws (it stays in the tree, it is not drawn here). Render with renderNode.
 */
export function guiDocumentPartSpecs(pageId: string, doc: GuiDocument = GUI_DOCUMENT): Array<Record<string, any>> {
  const entries = flattenGuiDocument(doc);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const specOf = (entry: GuiDocumentEntry): Record<string, any> => {
    const kids = drawnChildren(entry);
    return {
      type: entry.component,
      props: { ...(entry.props ?? {}), 'data-gui-node-id': entry.id },
      provenance: { source: 'document', documentPath: entry.id, note: entry.note },
      ...(kids.length ? { children: kids.map(specOf) } : {}),
    };
  };
  const drawnChildren = (entry: GuiDocumentEntry) =>
    entry.childIds.map((id) => byId.get(id)).filter((e): e is GuiDocumentEntry => Boolean(e && e.component && !e.route));
  const page = byId.get(pageId);
  return page ? drawnChildren(page).map(specOf) : [];
}

/**
 * Adds the parts of `extension` to `base` without changing `base`: a part in both keeps the base's own fields
 * and gains the extension's children; a part only in the extension is added. This is how an app (netget) puts its
 * own pages and bar elements on top of the root GUI instead of being a second GUI. The extension can add parts;
 * it cannot remove or replace the base's `component`/`route` of a part that already has one.
 */
export function mergeGuiDocument(base: GuiDocument, extension: GuiDocument | undefined): GuiDocument {
  if (!extension) return base;
  base = migrateLegacyGuiDocument(base);
  extension = migrateLegacyGuiDocument(extension);
  const mergeNode = (a: GuiDocumentNode | undefined, b: GuiDocumentNode): GuiDocumentNode => {
    if (!a) return structuredCloneNode(b);
    const out: GuiDocumentNode = { ...b, ...a };
    const keys = new Set([...Object.keys(a.children ?? {}), ...Object.keys(b.children ?? {})]);
    if (keys.size) {
      out.children = {};
      keys.forEach((k) => {
        out.children![k] = mergeNode(a.children?.[k], b.children?.[k] ?? ({} as GuiDocumentNode));
      });
    }
    return out;
  };
  const out: GuiDocument = { ...base };
  Object.keys(extension).forEach((k) => {
    out[k] = base[k] ? mergeNode(base[k], extension[k]) : structuredCloneNode(extension[k]);
  });
  return out;
}

function structuredCloneNode(node: GuiDocumentNode): GuiDocumentNode {
  return JSON.parse(JSON.stringify(node));
}

export type LeftBarSlots = {
  start: LeftBarElement[];
  defaults: LeftBarElement[];
  end: LeftBarElement[];
};

/**
 * The left bar's elements as the document declares them (children of `GUI.window.layout.bars.left` that have `to`), split by
 * `placement`, in declaration order. An element carries its document path as its node id, so the inspector shows
 * ONE node for it (the declared one), not a second runtime-numbered copy. An element that `requires` something is offered
 * only when it holds (runtime/capabilities.ts): without a session, or while its capability is denied or not yet resolved, it
 * is left out (`whenMissing: 'hide'`, the default) or kept and marked `off` (`'disable'`). With no options at all nothing that
 * requires anything is offered.
 */
export function leftBarSlots(
  doc: GuiDocument = GUI_DOCUMENT,
  options: { authenticated?: boolean; capabilities?: Readonly<Record<string, CapabilityState>> } = {}
): LeftBarSlots {
  const slots: LeftBarSlots = { start: [], defaults: [], end: [] };
  const prefix = `${barId('left')}.`;
  flattenGuiDocument(doc)
    .filter((e) => e.parentId === barId('left') && e.to)
    .forEach((e) => {
      const verdict = evaluateRequirement(e.requires, options);
      if (!verdict.met && verdict.whenMissing === 'hide') return;
      const key = e.id.slice(prefix.length);
      // `active` is NOT computed here on purpose (a 2026-10-02 attempt to
      // do exactly that was reverted) -- this function's own output feeds
      // TWO different paths downstream: `GUI`'s own `barSlots.start`/
      // `.end` (recomputed every render, so a `currentPath` option would
      // have worked there), AND `cleakerNavigationComposition.ts`'s
      // `builtinScopeOf()`, which freezes its result into a MODULE-LEVEL
      // CONSTANT (`BUILTIN_SCOPE`) computed once at import time -- any
      // `active` value baked in here would never update on navigation for
      // every item routed through that second path (confirmed live: Home/
      // Netget, which reach the page via `barSlots.start`/`.end`, updated
      // correctly; Users/Blockchain/URL, which reach it via
      // `useCleakerRootSidebar`'s cached `resolved` array, never did).
      // `active` is applied once, uniformly, AFTER both paths are merged
      // back together -- see `GUI`'s own `topBarRightElements`-adjacent
      // composition in Namespace.tsx (`withActiveLeftBarState`).
      const element = {
        type: 'link' as const,
        props: { id: key, label: e.label ?? key, to: e.to, icon: e.icon, 'data-gui-node-id': e.id, ...(verdict.met ? {} : { off: true }) },
      } as LeftBarElement;
      (e.placement === 'start' ? slots.start : e.placement === 'end' ? slots.end : slots.defaults).push(element);
    });
  return slots;
}
