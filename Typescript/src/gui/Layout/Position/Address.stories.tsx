// GUI.Address on its own (Address-Design.md): the root and the path, a ▾ on every declared level, the middle parts
// collapsing to "…" when the address does not fit. In the shell it is drawn by Namespace (cases 1 and 2).
import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { Box } from '@/gui/Atoms';
import Address, { type AddressLevel, type AddressProps } from './Address';

const level = (names: string[], current: string): AddressLevel => names.map((n) => ({ text: n, href: `#${n}`, current: n === current }));
const nav = () => true; // stay on the story

const meta: Meta<typeof Address> = {
  title: 'Layout/Address',
  component: Address,
  parameters: { layout: 'padded' },
  render: (args: AddressProps) => (
    <Box sx={{ display: 'flex', alignItems: 'center', height: 56, px: '20px', borderBottom: 1, borderColor: 'divider', maxWidth: 720 }}>
      <Address {...args} />
    </Box>
  ),
};
export default meta;
type Story = StoryObj<typeof Address>;

/** Case 1: the page IS the namespace. The namespace's ▾ lists your open links; the route's, the namespace's routes. */
export const Namespace: Story = {
  args: {
    root: { kind: 'namespace', text: 'cleaker.me', href: '/' },
    parts: [{ text: 'users' }],
    onNavigate: nav,
    levelOf: (i) => (i < 0
      ? [{ text: 'cleaker.me', current: true, onSelect: () => {} }, { text: 'ana.cleaker.me', onSelect: () => {} }, { text: 'neurons.me', title: 'neurons.me @ https://neurons.me', onSelect: () => {} }]
      : level(['users', 'keychain', 'blockchain', 'wallet'], 'users')),
  },
};

/** Case 2: a site with .GUI. The address starts at the site's host; every level declared has its ▾. */
export const SiteHost: Story = {
  args: {
    root: { kind: 'host', text: 'neurons-me.github.io', href: '/' },
    parts: [{ text: '.me', href: '#me' }, { text: 'Docs', href: '#docs' }, { text: 'Syntax' }],
    onNavigate: nav,
    hideRootBelow: 'md',
    levelOf: (i) => [
      level(['Docs', '.me', 'netget', 'Cleaker', 'monad', 'GUI'], '.me'),
      level(['Docs', 'Demos', 'Benchmarks', 'Tests'], 'Docs'),
      level(['Syntax', 'Axioms', 'Algebra of Contexts', 'Secrets'], 'Syntax'),
    ][i] ?? null,
  },
};

/** A level that is not declared has no ▾: the rule is the same for every part. */
export const UndeclaredLevel: Story = {
  args: { ...SiteHost.args, levelOf: (i) => (i === 1 ? level(['Docs', 'Demos'], 'Docs') : null) },
};

/** A place inside the page (the URL's `#twitch`): after a "#", not a "/" -- the same page, not another one. */
export const Fragment: Story = {
  args: {
    root: { kind: 'namespace', text: 'cleaker.me', href: '/' },
    parts: [{ text: 'keychain', href: '#keychain' }, { text: 'twitch', fragment: true }],
    onNavigate: nav,
    levelOf: (i) => (i === 0 ? level(['users', 'keychain', 'blockchain', 'wallet'], 'keychain') : null),
  },
};
