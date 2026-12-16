// this-wallet.d.ts — the two pure data modules the Wallet branch reads from this.wallet (neurons-me/.wallet, wallet.npm),
// resolved by vite.config.js to packages/wallet beside this package, or to thisWallet.stub.ts (null) when absent.
declare module 'this.wallet/networks' {
  export const defaultNetworks: Record<string, import('../gui/All.This/Cleaker/Wallet/thisWalletTree').EvmNetwork> | null;
}
declare module 'this.wallet/rpcs' {
  export const RPCS: Record<string, string[]> | null;
}
