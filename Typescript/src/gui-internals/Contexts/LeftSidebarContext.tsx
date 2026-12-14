// src/gui/contexts/LeftSidebarContext.tsx
import React, { createContext, useState } from 'react';
export type LeftSidebarView = 'rail' | 'expanded' | 'mobile';
export type LeftSidebarContextType = {
  view: LeftSidebarView;
  setView: (view: LeftSidebarView) => void;
  /**
   * Cross-highlight: the route an Address ▾ entry is being hovered/focused on (normalized path), so the sidebar entry
   * that leads there lights up too. null: nothing hovered.
   */
  hoveredRoute: string | null;
  setHoveredRoute: (href: string | null) => void;
};

/**
 * A route as compared across the address and the sidebar: same-origin full URLs become their path, query and hash are
 * dropped, trailing slashes trimmed ('/business/data/' == '/business/data'). Another origin, or nothing: null.
 */
export function normalizeRoute(href: string | null | undefined): string | null {
  if (href == null) return null;
  let s = String(href).trim();
  if (!s) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s) || s.startsWith('//')) {
    try {
      const origin = typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
      const u = new URL(s, origin);
      if (typeof window !== 'undefined' && u.origin !== window.location.origin) return null;
      s = u.pathname;
    } catch { return null; }
  }
  s = s.split('#')[0].split('?')[0];
  if (!s.startsWith('/')) return null;
  return s.replace(/\/+$/, '') || '/';
}

const NO_HOVER = { hoveredRoute: null as string | null, setHoveredRoute: (_href: string | null) => {} };

export const LeftSidebarContext = createContext<LeftSidebarContextType | undefined>(undefined);
export const LeftBarProvider: React.FC<{ children: React.ReactNode; initialView?: LeftSidebarView }> = ({
  children,
  initialView = 'rail',
}) => {
  const [view, setView] = useState<LeftSidebarView>(initialView);
  const [ownHovered, setHovered] = useState<string | null>(null);
  // GRO-42: a Layout nested in the shell's own provider (the QR capsule's hover link) shares that ONE hover link, so the
  // page inside the Layout (the identity root's children) and the capsule's GUI.Address light each other. The bar view
  // stays this provider's own.
  const parent = React.useContext(LeftSidebarContext);
  const hoveredRoute = parent ? parent.hoveredRoute : ownHovered;
  const parentSet = parent?.setHoveredRoute;
  const setHoveredRoute = React.useCallback((href: string | null) => {
    if (parentSet) { parentSet(href); return; }
    const next = normalizeRoute(href);
    setHovered((prev) => (prev === next ? prev : next));
  }, [parentSet]);
  const value = React.useMemo(() => ({ view, setView, hoveredRoute, setHoveredRoute }), [view, hoveredRoute, setHoveredRoute]);
  return (
    <LeftSidebarContext.Provider value={value}>
      {children}
    </LeftSidebarContext.Provider>
  );
};

/** The hover-route link, safe outside a Layout: no provider -> nothing hovered, and setting it does nothing. */
export function useHoverRoute(): { hoveredRoute: string | null; setHoveredRoute: (href: string | null) => void } {
  const ctx = React.useContext(LeftSidebarContext);
  return ctx && ctx.setHoveredRoute ? { hoveredRoute: ctx.hoveredRoute, setHoveredRoute: ctx.setHoveredRoute } : NO_HOVER;
}
