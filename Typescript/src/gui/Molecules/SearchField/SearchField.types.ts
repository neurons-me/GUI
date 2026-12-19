import type { SxProps, Theme } from '@mui/material/styles';

export type SearchFieldResult = {
  id: string;
  label: string;
  avatarSrc?: string | null;
  avatarFallback?: string;
  /** A handle from this person's recent searches (shown with a history icon). */
  recent?: boolean;
  /** Leading icon for a page or tool. Handles keep the avatar when present. */
  icon?: string;
  kind?: 'page' | 'tool' | 'handle' | 'recent' | 'url';
  route?: string;
  tool?: 'grid' | 'inspector';
  handle?: string;
};

export type SearchFieldProps = {
  /** Controlled query text — SearchField renders and collapses/expands, it does not fetch or filter. */
  query: string;
  onQueryChange: (query: string) => void;
  /** Already-filtered results to show in the dropdown. */
  results: SearchFieldResult[];
  onSelectResult: (result: SearchFieldResult) => void;
  /** When set, each recent (or any result) can be removed with a small ×. */
  onRemoveResult?: (result: SearchFieldResult) => void;
  placeholder?: string;
  /** Shown when the query is non-empty and results is empty. Defaults to a generic "no match" line. */
  emptyLabel?: string;
  /** aria-label for the collapsed icon button. */
  ariaLabel?: string;
  /**
   * Fires whenever the collapsed/expanded state actually changes (click to
   * open, Escape/close-button/blur-with-empty-query to collapse) — never on
   * every render. For a caller that positions something ELSE next to this
   * field's collapsed icon (a fixed-corner badge, another control): this
   * field only ever reserves its own collapsed-icon width, so without this,
   * the caller has no way to know the field is about to grow to
   * `min(280px, 100vw - 32px)` and move out from under whatever sits beside
   * it. Optional — omit if nothing else needs to react to this.
   */
  onExpandedChange?: (expanded: boolean) => void;
  /**
   * Width/height of the COLLAPSED icon button, in px. Defaults to 40.
   * Exists so a caller placing a differently-sized element next to this
   * field's collapsed icon (Namespace.tsx's position QRme badge, which
   * sizes itself to its own QR's real achievable size rather than a fixed
   * 40px — see QR.me.tsx's `resolveTopbarQrSize()`) can match the two
   * exactly instead of leaving a visible size mismatch between them
   * (flagged live 2026-10-02: "no están a la par, no están cuadrados").
   * Has no effect once expanded (the expanded field's own
   * `min(280px, 100vw - 32px)` width is unrelated to this).
   */
  collapsedSize?: number;
  /** Start expanded (input focused) -- a search opened from elsewhere (the docked QR's Search, ⌘K) is already open. */
  defaultExpanded?: boolean;
  /** Open, the field fills its container (a bar's row) instead of its own 280px. */
  fullWidth?: boolean;
  maxResults?: number;
  /**
   * `dropdown` (default) shows the results list under the field.
   * `none` keeps keyboard movement (arrows / Enter) over `results` but
   * does not draw a list — used when the QR Keys tree is itself the list.
   */
  resultsMode?: 'dropdown' | 'none';
  /**
   * Quick filters drawn at the head of the open dropdown (Instagram-style: Top · Users · Pages). The caller owns the
   * filtering; SearchField only draws the chips and reports a pick. With `resultsMode: 'none'` the chips still show.
   */
  scopes?: ReadonlyArray<{ id: string; label: string; icon?: string }>;
  scope?: string;
  onScopeChange?: (scope: string) => void;
  className?: string;
  sx?: SxProps<Theme>;
  ['data-gui-node-id']?: string;
  ['data-gui-component']?: string;
};

export type SearchFieldResolverSpec = {
  type?: 'SearchField';
  props?: SearchFieldProps;
};
