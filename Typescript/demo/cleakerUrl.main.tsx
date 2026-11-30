// cleakerUrl.main.tsx -- the real <Cleaker> from source, with kind 'url' in its top search: type https://… to open a
// page in /url, then links[…] to walk from it. No network: the namespace is a made-up one, every Cleaker fetch goes to
// the story mocks (a door that answers its layer probes, nothing else); only pages are read, through this.url's local reader at /url/read (demo/urlReader.ts).
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import Theme from '@/gui/Theme/Theme';
import { Me } from '@/react/Me';
import Cleaker from '@/gui/All.This/Cleaker/Cleaker';
import { ConnectionSeamsContext } from '@/gui/All.This/Cleaker/useQRConnect';
import { NOTHING_ANSWERS } from '@/gui/All.This/Cleaker/storyMocks';
import { UrlReaderProvider } from '@/gui/All.This/URL/urlReader';
import { demoUrlReader } from './urlReader';

// A door that answers its two layer probes (and nothing else), so /url (needs: monad) renders. Still no network.
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const DOOR_UP: typeof NOTHING_ANSWERS = {
  ...NOTHING_ANSWERS,
  fetchImpl: async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith('/gateway-identity')) return json({ gatewayId: 'demo-door' });
    if (url.endsWith('/__surface')) return json({ monadId: 'demo-monad' });
    return NOTHING_ANSWERS.fetchImpl!(input, init);
  },
};

const reader = new URLSearchParams(window.location.search).has('noreader') ? null : demoUrlReader;

createRoot(document.getElementById('root')!).render(
  <ConnectionSeamsContext.Provider value={DOOR_UP}>
    <Theme>
      <Me>
        <UrlReaderProvider reader={reader}>
          <Cleaker namespace="url.test" />
        </UrlReaderProvider>
      </Me>
    </Theme>
  </ConnectionSeamsContext.Provider>,
);
