// "Instalar cleaker": the one small action the QR.me panel offers when the cleaker extension is not here. Nothing when it is
// (or while still asking). Chrome has no inline install, so it is a plain link to the install page: the Chrome Web Store
// listing once there is one, the extension's README until then (CLEAKER_EXTENSION_INSTALL_URL, configurable).
import React from 'react';
import Link from '@mui/material/Link';
import { useCleakerExtension } from '@/react/useCleakerExtension';
import type { CleakerExtensionOptions } from '@/core/extension/detectCleakerExtension';

export type CleakerExtensionActionProps = CleakerExtensionOptions & {
  /** The action's text. */
  label?: string;
};

export default function CleakerExtensionAction({ label = 'Instalar cleaker', ...options }: CleakerExtensionActionProps) {
  const ext = useCleakerExtension(options);
  if (ext.status !== 'missing') return null;
  return (
    <div style={{ alignSelf: 'stretch', textAlign: 'center', paddingTop: 12, paddingBottom: 4 }} data-cleaker-extension="missing">
      <Link
        href={ext.installUrl}
        target="_blank"
        rel="noopener noreferrer"
        underline="hover"
        variant="caption"
        color="text.secondary"
        data-cleaker-install=""
        sx={{ cursor: 'pointer' }}
      >
        {label}
      </Link>
    </div>
  );
}

