// The two marks in the bars (Roles-and-Territories.md §3): an app's brand (the author's) and the person's QR.me (theirs),
// on a page that uses .GUI. The person picks the corner (the `identityCorner` control); the brand takes the other end.
import React, { useMemo } from 'react';
import ME from 'this.me';
import type { Meta, StoryObj } from '@storybook/react';
import { AppShell } from '@/runtime/AppShell';
import type { AppDeclaration } from '@/runtime/mountApp';
import { RunMe } from '@/runtime/run-me';
import { Typography } from '@/gui/Atoms';
import { Hero, Stack } from '@/gui/Molecules';
import { BarBrandCell, MARK_CORNERS, QrBadge, SiteBrand, type MarkCorner } from './Position';
import { markDisclosure, placeMarks, type MarkBarState, type MarkSlot } from './placeMarks';

// PUBLIC, reproducible test seed for this story only: not an identity, grants no authority.
// Passing it explicitly keeps the identity the same on every .me: up to 4.5.0 a seedless new ME() generated + persisted a random
// anonymous seed (this.me.seed:v1); after 4.5.0 (.me 90832cb) it is the void constant, nothing stored.
const DEMO_SEED = 'storybook-demo:position-marks';

function Home() {
  return (
    <Hero height="100vh" mode="left" padding={{ xs: 3, md: 8 }} contentMaxWidth={680}>
      <Stack spacing={2} alignItems="flex-start">
        <Typography variant="h3">Two marks</Typography>
        <Typography variant="body1">
          The app's brand says whose page this is. The QR says who you are. Move your QR with the identityCorner control: the
          brand takes the other end of the same edge, else the diagonal, else the first free place.
        </Typography>
      </Stack>
    </Hero>
  );
}

const app: AppDeclaration = { id: 'marks', namespace: 'apps.marks', title: 'Neurons', theme: 'neurons.me', views: { home: Home } };
const NAV = [{ route: 'home', label: 'Home', icon: 'home' }];

function MarksPreview({ identityCorner, username }: { identityCorner: MarkCorner; username?: string }) {
  const me = useMemo(() => new ME(DEMO_SEED) as any, []);
  const runtime = useMemo(() => RunMe(me), [me]);
  const value = `https://cleaker.me/?at=${encodeURIComponent(window.location.href)}`;
  return (
    <AppShell
      app={app}
      me={me}
      runtime={runtime}
      navItems={NAV}
      position={`cleaker.me @ ${window.location.host}`}
      brand={<SiteBrand label="Neurons" href="#" />}
      identity={(
        <BarBrandCell component="button" type="button" title="your .me" data-gui-node-id="GUI.window.layout.marks.identity" sx={{ width: 48, height: 48, minWidth: 48, flex: 'none' }}>
          <QrBadge value={value} status="confirmed" clickFlip={false} hoverFlip={false} cursor="pointer" />
        </BarBrandCell>
      )}
      identityCorner={identityCorner}
      identityUsername={username || undefined}
    />
  );
}

const meta = {
  title: 'Layout/Marks (brand + QR.me)',
  component: MarksPreview,
  parameters: { layout: 'fullscreen' },
  argTypes: { identityCorner: { control: 'inline-radio', options: [...MARK_CORNERS] }, username: { control: 'text' } },
  args: { identityCorner: 'top-left', username: 'jabellae' },
} satisfies Meta<typeof MarksPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const PersonTopLeft: Story = { args: { identityCorner: 'top-left' } };
export const PersonTopRight: Story = { args: { identityCorner: 'top-right' } };
export const PersonBottomLeft: Story = { args: { identityCorner: 'bottom-left' } };
export const NoUsername: Story = { args: { identityCorner: 'top-left', username: '' } };

// Symmetric disclosure (Address-Design.md §10): both marks, the brand with its Address and the person's QR.me, open
// their content by the same rule (`markDisclosure`). The left sidebar is `expanded`, a `rail` or `off`; the QR sits at
// top-right, so the brand takes top-left (`left.brand`, or `top.start` when there is no left sidebar).
const BAR_STATES: readonly MarkBarState[] = ['expanded', 'rail', 'off'];
const SIBLINGS = ['Docs', 'Demos', 'Syntax'];

function MarkLine({ name, slot, bars }: { name: string; slot: MarkSlot; bars: { left?: MarkBarState; right?: MarkBarState } }) {
  const d = markDisclosure(slot, bars);
  return (
    <Typography variant="body2" component="div" sx={{ fontFamily: 'monospace' }}>
      {name}: {slot} → {d.mode}
      {d.mode === 'popover' ? ` @ ${d.anchor ?? 'corner'}` : ''}
    </Typography>
  );
}

function DisclosureByBarState() {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={3} sx={{ p: 3 }} alignItems="stretch">
      {BAR_STATES.map((left) => {
        const placed = placeMarks({ identity: 'top-right', bars: { top: true, left: left !== 'off' }, brand: true });
        const bars = { left };
        const brand = markDisclosure(placed.brand, bars);
        return (
          <Stack key={left} spacing={1} sx={{ flex: 1, p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
            <Typography variant="h6">left sidebar: {left}</Typography>
            <Stack direction="row" spacing={1} alignItems="center">
              <SiteBrand label="Neurons" href="#" />
              <Typography variant="body2" component="span" sx={{ fontFamily: 'monospace' }}>
                neurons.me / business{brand.mode === 'popover' ? ' ▾' : ''}
              </Typography>
              <span style={{ flex: 1 }} />
              <QrBadge value="https://cleaker.me/" status="confirmed" clickFlip={false} hoverFlip={false} />
            </Stack>
            {left === 'expanded' && (
              <Stack spacing={0.5}>
                {SIBLINGS.map((s) => <Typography key={s} variant="body2">{s}</Typography>)}
              </Stack>
            )}
            {left === 'rail' && <Typography variant="body2" color="text.secondary">▪ ▪ ▪ (icons only)</Typography>}
            <MarkLine name="brand + Address" slot={placed.brand} bars={bars} />
            <MarkLine name="QR.me" slot={placed.identity} bars={bars} />
          </Stack>
        );
      })}
    </Stack>
  );
}

export const SymmetricDisclosure: Story = { render: () => <DisclosureByBarState /> };
