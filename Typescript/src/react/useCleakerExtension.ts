// useCleakerExtension(): is the cleaker extension here? Asks once on mount (detectCleakerExtension) and again when the
// person comes back to the tab, until it is found -- so installing it in another tab and returning is enough.
import React from 'react';
import {
  CLEAKER_EXTENSION_INSTALL_URL,
  detectCleakerExtension,
  type CleakerExtensionDetection,
  type CleakerExtensionOptions,
} from '@/core/extension/detectCleakerExtension';

export type CleakerExtensionState = {
  /** 'checking' until the first answer; then 'installed' or 'missing'. */
  status: 'checking' | 'installed' | 'missing';
  installed: boolean;
  version: string | null;
  /** Where the install action leads. */
  installUrl: string;
  /** Ask again now. */
  refresh: () => void;
};

export function useCleakerExtension(options: CleakerExtensionOptions = {}): CleakerExtensionState {
  const { extensionId, installUrl = CLEAKER_EXTENSION_INSTALL_URL, timeoutMs } = options;
  const [detection, setDetection] = React.useState<CleakerExtensionDetection | null>(null);
  const alive = React.useRef(true);
  const ask = React.useCallback(() => {
    detectCleakerExtension({ extensionId, timeoutMs }).then((d) => { if (alive.current) setDetection((prev) => (prev && prev.installed === d.installed && (!d.installed || (prev.installed && prev.version === d.version)) ? prev : d)); });
  }, [extensionId, timeoutMs]);
  React.useEffect(() => {
    alive.current = true;
    ask();
    return () => { alive.current = false; };
  }, [ask]);
  const installed = detection?.installed === true;
  React.useEffect(() => {
    if (installed || typeof window === 'undefined') return undefined;
    const again = () => { if (document.visibilityState !== 'hidden') ask(); };
    window.addEventListener('focus', again);
    document.addEventListener('visibilitychange', again);
    return () => { window.removeEventListener('focus', again); document.removeEventListener('visibilitychange', again); };
  }, [installed, ask]);
  return {
    status: detection === null ? 'checking' : detection.installed ? 'installed' : 'missing',
    installed,
    version: detection && detection.installed ? detection.version : null,
    installUrl,
    refresh: ask,
  };
}

