// Search scopes (src/runtime/searchGraph.ts): Top · Users · Pages, Instagram-style. Users is the namespace's directory
// (who has a claim here), listed before anything is typed; `@…` is a users query in any scope.
import assert from 'node:assert/strict';
import { effectiveScope, querySearchGraph, SEARCH_SCOPES, SEARCH_USERS_MAX } from '../src/runtime/searchGraph';

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n += 1; };

const handles = ['devowner', 'claude', 'grok', 'chatgpt', 'orwell'].map((username) => ({ username }));
const labels = (items: { label: string }[]) => items.map((i) => i.label);

eq(SEARCH_SCOPES.map((s) => s.id), ['top', 'users', 'pages'], 'three quick filters, Top first');
eq(effectiveScope('clau'), 'top', 'no scope chosen: top');
eq(effectiveScope('@cl'), 'users', '@ is a users query');
eq(effectiveScope('  @cl', 'pages'), 'users', '@ wins over a chosen scope');
eq(effectiveScope('keys', 'pages'), 'pages', 'otherwise the chosen scope');

// users: the directory before anything is typed, in its own order
eq(labels(querySearchGraph('', { scope: 'users', handles }, SEARCH_USERS_MAX)), ['@devowner', '@claude', '@grok', '@chatgpt', '@orwell'], 'empty: the whole directory');
eq(labels(querySearchGraph('@', { handles }, SEARCH_USERS_MAX)), ['@devowner', '@claude', '@grok', '@chatgpt', '@orwell'], 'a bare @: the whole directory too');
eq(labels(querySearchGraph('o', { scope: 'users', handles })), ['@orwell', '@devowner', '@grok'], 'typed: starts-with first, then contains, directory order kept');
eq(labels(querySearchGraph('@GR', { handles })), ['@grok'], 'case-insensitive, @ stripped');
eq(querySearchGraph('zzz', { scope: 'users', handles }), [], 'no match: nothing');
eq(querySearchGraph('', { scope: 'users', handles }).every((i) => i.kind === 'handle' || i.kind === 'recent'), true, 'users scope lists users only');
eq(querySearchGraph('', { scope: 'users', handles }, 2).length, 2, 'capped');

// recents: first, but only while they are still users of this directory
eq(labels(querySearchGraph('', { scope: 'users', handles, recents: ['grok', 'ghost'] })), ['@grok', '@devowner', '@claude', '@chatgpt', '@orwell'], 'a recent user leads; a recent that is not in the directory is not a user here');

// pages: the GUI's own pages and tools, never handles
const pages = querySearchGraph('', { scope: 'pages', handles }, 99);
eq(pages.length > 0 && pages.every((i) => i.kind === 'page' || i.kind === 'tool'), true, 'pages scope: pages and tools only, listed before typing');
eq(querySearchGraph('claude', { scope: 'pages', handles }).some((i) => i.kind === 'handle'), false, 'a handle never shows under Pages');

// top is unchanged: empty shows recents only, typed mixes everything
eq(querySearchGraph('', { handles }), [], 'top, empty, no recents: nothing (as before)');
eq(labels(querySearchGraph('claude', { handles })).includes('@claude'), true, 'top still finds users');

// signed in: the identity's own branches are places in Top and Pages, never in Users
const entries = [{ id: 'wallet', label: 'Wallet', to: '/wallet', icon: 'account_balance_wallet' }, { id: 'keys', label: 'Keys', to: '/keychain', icon: 'key' }];
const wal = querySearchGraph('wal', { handles, entries });
eq(wal[0]?.label, 'Wallet', 'top: a branch of my tree is found, and leads');
eq(wal[0]?.route, '/wallet', 'it goes to the branch (branchKept lands it on its pane)');
eq(querySearchGraph('', { scope: 'pages', handles, entries }, 99).slice(0, 2).map((i) => i.label), ['Wallet', 'Keys'], 'pages: my branches first');
eq(querySearchGraph('wal', { scope: 'users', handles, entries }), [], 'users: never a branch');
eq(querySearchGraph('wal', { handles }).some((i) => i.id.startsWith('entry:')), false, 'no session (no entries): no branches of mine');
const profile = { id: 'profile', label: 'Profile', to: '/profile', icon: 'person' };
eq(querySearchGraph('pro', { handles, entries: [profile] }).filter((i) => i.route === '/profile').map((i) => i.id), ['entry:profile'], 'the branch and the document page for one route are one result (the branch)');

console.log(`searchScopes: ${n} checks passed`);
