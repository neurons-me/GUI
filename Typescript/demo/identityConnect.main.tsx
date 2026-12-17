// Harness for tests/integration/identityConnect.browser.test.mjs: the bare landing (Namespace) in namespace mode, at a
// demo door (demoNamespaceDoor.ts) that answers for `namespace` -- no monad, no agent. onConnect only records what it
// was given and when (inside the gesture or not); the standing it draws back is the caller's, as netget's would be.
//   ?mode=off    the landing without identityConnect (the sign-in form as before)
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import Theme from '@/gui/Theme/Theme';
import { SeedSessionProvider } from '@/react/session/SeedSessionProvider';
import Namespace from '@/react/session/Namespace';
import { setActiveNamespaceRoot } from '@/gui/All.This/Cleaker/signedRequest';
import { ConnectionSeamsContext } from '@/gui/All.This/Cleaker/useQRConnect';
import { DEMO_NAMESPACE, demoNamespaceFetch, demoNamespaceSeams } from '../src/stories/demoNamespaceDoor';
import type { NamespaceIdentityContext, NamespaceStanding } from '@/react/session/identityConnect';

type Recorded = { kind: 'connect' | 'change' | 'action'; context?: NamespaceIdentityContext; userActivation?: boolean };
declare global { interface Window { __identityConnect: Recorded[] } }
window.__identityConnect = [];
const record = (r: Recorded) => { window.__identityConnect.push(r); };
// Whether this call runs inside a user gesture: what lets window.open through a popup blocker.
const activation = () => Boolean((navigator as any).userActivation?.isActive);

const PAGE_ORIGIN = window.location.origin;
setActiveNamespaceRoot(DEMO_NAMESPACE);
const params = new URLSearchParams(window.location.search);
const off = params.get('mode') === 'off';
window.history.replaceState(null, '', '/');

function Door() {
  const [standing, setStanding] = React.useState<NamespaceStanding | null>(null);
  const [busy, setBusy] = React.useState(false);
  const onConnect = React.useCallback((context: NamespaceIdentityContext) => {
    record({ kind: 'connect', context, userActivation: activation() });
    setBusy(true);
    setStanding({ line: context.namespace + ' @ ' + window.location.host, progress: 'Approve in the window that opened…' });
    // The caller's flow answers later; its next step needs its own click.
    setTimeout(() => {
      setBusy(false);
      setStanding({
        line: context.namespace + ' @ ' + window.location.host,
        error: context.identity === 'bad' ? 'Your .me agent answered for a different .me than the one you typed.' : null,
        text: context.identity === 'bad' ? null : 'owner of this gateway',
        action: { label: 'Check my standing', onClick: () => record({ kind: 'action', userActivation: activation() }) },
      });
    }, 150);
  }, []);
  const onNamespaceChange = React.useCallback((context: NamespaceIdentityContext) => record({ kind: 'change', context }), []);
  return (
    <Namespace
      namespaceSource="address"
      cleakerEndpoint={PAGE_ORIGIN}
      netgetMonadOrigin={PAGE_ORIGIN}
      {...(off ? {} : { identityConnect: { onConnect, busy }, onNamespaceChange, standing })}
    />
  );
}

createRoot(document.getElementById('root')!).render(
  <Theme>
    <ConnectionSeamsContext.Provider value={demoNamespaceSeams}>
      <SeedSessionProvider transportOrigin={PAGE_ORIGIN} sessionBackend="cleaker" fetchImpl={demoNamespaceFetch}>
        <Door />
      </SeedSessionProvider>
    </ConnectionSeamsContext.Provider>
  </Theme>,
);
