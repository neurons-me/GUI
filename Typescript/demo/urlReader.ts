// urlReader.ts -- the DEMO page reader for cleaker's /url view: this.url's crawl()/walk() (from source, next to this
// repo in all.this), reading through this.url's LOCAL reader that the dev server exposes at /url/read (reader.ts: your
// machine reads, public addresses only; only this server's own pages may ask). A real setup exposes the same handler
// from the user's own monad.
import type { UrlReader } from '@/gui/All.This/URL/urlReader';
import { crawl } from '../../../url/npm/src/crawl.ts';
import { walk } from '../../../url/npm/src/walk.ts';
import { httpFetchPage } from '../../../url/npm/src/reader-client.ts';

const fetchPage = httpFetchPage('/url/read');

export const demoUrlReader: UrlReader = {
  open: (href, signal) => crawl(href, { fetchPage, depth: 0, signal }),
  walk: (from, expression, signal) => walk(from, expression, { fetchPage, maxPages: 25, signal }),
};
