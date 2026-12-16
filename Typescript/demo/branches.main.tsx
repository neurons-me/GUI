// branches.main.tsx — PROTOTYPE harness for the branch pattern (no backend): the real namespace shell, signed in as a stand-in identity,
// opened at the path given by ?at= (default /keychain). Only the session's identity fields are stood in; everything else
// is the real SeedSessionProvider over the Storybook demo door (src/stories/demoNamespaceDoor.ts). Service keys are seeded
// into this browser's localStorage with fake values so some services read as "set".
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import Theme from '@/gui/Theme/Theme';
import { SeedSessionProvider, useOptionalSeedSessionContext, type SeedSessionContextValue } from '@/react/session/SeedSessionProvider';
import Namespace from '@/react/session/Namespace';
import { setActiveNamespaceRoot } from '@/gui/All.This/Cleaker/signedRequest';
import { ConnectionSeamsContext } from '@/gui/All.This/Cleaker/useQRConnect';
import { DEMO_NAMESPACE, demoNamespaceFetch, demoNamespaceSeams } from '../src/stories/demoNamespaceDoor';
import { hasServiceKeys, saveServiceKeys, type ServiceId } from '@/gui/All.This/Cleaker/Keys/serviceKeyVault';
import { demoServiceFields } from '@/gui/All.This/Cleaker/Keys/serviceKeys.storyFixtures';

const params = new URLSearchParams(window.location.search);
const AT = params.get('at') || '/keychain';
const THEME = params.get('theme') || 'neurons.me';
const PAGE_ORIGIN = window.location.origin;
setActiveNamespaceRoot(DEMO_NAMESPACE);
const HANDLE = 'pancholorenzo';
const SEMANTIC = HANDLE + '.' + DEMO_NAMESPACE;
const CTX_KEY = '__THIS_GUI_SEED_SESSION_CONTEXT__';

function SignedInAs({ children }: { children: React.ReactNode }) {
  const real = useOptionalSeedSessionContext();
  const Ctx = (globalThis as unknown as Record<string, React.Context<SeedSessionContextValue | null>>)[CTX_KEY];
  const value = React.useMemo(() => {
    if (!real) return real;
    const session = { ...(real.session ?? {}), signPayload: async () => ({ signature: 'demo', publicKey: 'demo' }) } as unknown as SeedSessionContextValue['session'];
    return { ...real, authenticated: true, status: 'ready', semanticNamespace: SEMANTIC, identityHash: 'demo-identity-hash', session } as SeedSessionContextValue;
  }, [real]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// The keychain's own list (GET /api/v1/keychain/keys) answers with three fake records; nothing else is intercepted.
const DEMO_KEYS = [
  { keyId: 'k-laptop', label: 'This laptop', publicKey: 'demo', admin: true, authorization: 'active', addedAt: Date.now() - 864e5 * 20, addedBy: 'root' },
  { keyId: 'k-phone', label: 'Phone', publicKey: 'demo', admin: false, authorization: 'active', addedAt: Date.now() - 864e5 * 6, addedBy: 'k-laptop' },
  { keyId: 'k-old', label: 'Old desktop', publicKey: 'demo', admin: false, authorization: 'revoked', addedAt: Date.now() - 864e5 * 90, addedBy: 'root', revokedAt: Date.now() - 864e5 * 30 },
];
const realFetch = window.fetch.bind(window);
window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (/\/api\/v1\/keychain\/keys\?/.test(url)) return new Response(JSON.stringify({ keys: DEMO_KEYS }), { status: 200, headers: { 'content-type': 'application/json' } });
  return realFetch(input as RequestInfo, init);
}) as typeof fetch;

// A few services already saved (fake values, encrypted with a demo passphrase) so the status dots have both states.
const SEEDED: ServiceId[] = ['twitch', 'github', 'npm', 'openai'];
async function seed() {
  for (const s of SEEDED) if (!hasServiceKeys(SEMANTIC, s)) await saveServiceKeys(SEMANTIC, s, demoServiceFields(s), 'demo-passphrase');
}

window.history.replaceState(null, '', AT + window.location.hash);
await seed().catch(() => undefined);
createRoot(document.getElementById('root')!).render(
  <Theme initialThemeId={THEME} initialMode="dark">
    <ConnectionSeamsContext.Provider value={demoNamespaceSeams}>
      <SeedSessionProvider transportOrigin={PAGE_ORIGIN} sessionBackend="cleaker" fetchImpl={demoNamespaceFetch}>
        <SignedInAs>
          <Namespace namespaceSource="address" cleakerEndpoint={PAGE_ORIGIN} netgetMonadOrigin={PAGE_ORIGIN} />
        </SignedInAs>
      </SeedSessionProvider>
    </ConnectionSeamsContext.Provider>
  </Theme>,
);
