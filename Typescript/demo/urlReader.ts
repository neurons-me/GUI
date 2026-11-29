// urlReader.ts -- the DEMO page reader for cleaker's /url view: this.url's crawl()/walk() (from source, next to this
// repo in all.this) reading through the dev server's guarded /__page (server/pageFetch.mjs: public addresses only,
// re-checked on every redirect, 8 s, 3 MB). Not for production: a real door needs its own reader (still to be designed).
import type { UrlReader } from '@/gui/All.This/URL/urlReader';
import { crawl, type FetchPage } from '../../../url/npm/src/crawl.ts';
import { walk } from '../../../url/npm/src/walk.ts';

const fetchPage: FetchPage = async (href, signal) => {
  const res = await fetch(`/__page?url=${encodeURIComponent(href)}`, { signal });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data;
};

export const demoUrlReader: UrlReader = {
  open: (href, signal) => crawl(href, { fetchPage, depth: 0, signal }),
  walk: (from, expression, signal) => walk(from, expression, { fetchPage, maxPages: 25, signal }),
};
