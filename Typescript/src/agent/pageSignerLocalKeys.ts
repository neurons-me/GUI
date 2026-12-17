// The keys this browser holds, for the page signer (pageSigner.ts LocalKeys): the keychain page's own local vault
// (localKeychainKeyVault.ts), the same entries and the same in-memory unlock the Keys page uses. Nothing new is stored.
import {
  findLocalEntryByRegisteredKeyId,
  isLocalKeyUnlocked,
  signWithLocalKey,
  unlockLocalKey,
} from '@/gui/All.This/Cleaker/Keys/localKeychainKeyVault';
import type { LocalKeys } from './pageSigner';

export const browserLocalKeys: LocalKeys = Object.freeze({
  find(namespace: string, keyId: string) {
    const entry = findLocalEntryByRegisteredKeyId(namespace, keyId);
    return entry ? { publicKeyRaw: entry.publicKeyRaw } : null;
  },
  isUnlocked: (namespace: string, publicKeyRaw: string) => isLocalKeyUnlocked(namespace, publicKeyRaw),
  unlock: (namespace: string, publicKeyRaw: string, passphrase: string) => unlockLocalKey(namespace, publicKeyRaw, passphrase),
  sign: (namespace: string, publicKeyRaw: string, bytes: string) => signWithLocalKey(namespace, publicKeyRaw, bytes),
});
