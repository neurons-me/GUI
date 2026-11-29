// urlReader.tsx -- who reads other sites' pages for the /url view. GUI does not: the host gives a reader.
//
// A browser cannot read another site's HTML, and a server that reads it for you is fetching on someone else's behalf
// (the SSRF problem: private addresses, cloud metadata, redirects into the LAN). That reader is a decision of the host,
// not of a component library, so GUI only declares the seam:
//
//   <UrlReaderProvider reader={{ open, walk }}>…</UrlReaderProvider>
//
//   open(href)        -> this.url's crawl(href, { fetchPage, depth: 0 })      the page and its links
//   walk(from, expr)  -> this.url's walk(from, expr, { fetchPage })          the links the expression picks
//
// Today only the demo server provides one (server/pageFetch.mjs behind /__page, demo/urlReader.ts). Without a reader the
// /url view says so instead of pretending; the production reader (the monad, with the same public-address guard) is
// still to be designed.
import * as React from 'react';
import type { URLGraphEdge, URLGraphNode, URLGraphPath } from './URLGraph';

export type UrlPageGraph = { root: string; nodes: URLGraphNode[]; edges: URLGraphEdge[] };
export type UrlWalkGraph = UrlPageGraph & Omit<URLGraphPath, 'steps'> & {
  steps: Array<{ text: string; reached: number }>;
  reached: string[];
  truncated: boolean;
};

export type UrlReader = {
  open: (href: string, signal?: AbortSignal) => Promise<UrlPageGraph>;
  walk?: (from: string, expression: string, signal?: AbortSignal) => Promise<UrlWalkGraph>;
};

const UrlReaderContext = React.createContext<UrlReader | null>(null);

export function UrlReaderProvider({ reader, children }: { reader: UrlReader | null; children?: React.ReactNode }) {
  return <UrlReaderContext.Provider value={reader}>{children}</UrlReaderContext.Provider>;
}

export function useUrlReader(): UrlReader | null {
  return React.useContext(UrlReaderContext);
}
