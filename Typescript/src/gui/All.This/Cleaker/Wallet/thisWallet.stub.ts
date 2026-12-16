// thisWallet.stub.ts -- what 'this.wallet/eth' resolves to when the .wallet package is not beside this one (packages/wallet
// in all.this). defaultNetworks is null, so WalletBranch shows its sample tree and never calls the rest: they exist only so
// the bundle links. The real logic lives in this.wallet (wallet.npm/src/types/eth); nothing is reimplemented here.
const absent = (): never => { throw new Error('this.wallet is not available in this build'); };
export const defaultNetworks = null;
export const DEFAULT_TESTNET = 'sepolia';
export const RPCS = null;
export const GAP_LIMIT = 20;
export const BIP44_ACCOUNT_PATH = "m/44'/60'/0'/0";
export const isTestnet = absent;
export const proxyUrl = absent;
export const rpcCandidates = absent;
export const bip44Path = absent;
export const generateMnemonic = absent;
export const isValidMnemonic = absent;
export const deriveAccounts = absent;
export const deriveAccount = absent;
export const initialIndexState = absent;
export const visibleIndexes = absent;
export const nextAccount = absent;
export const hideIndex = absent;
export const showIndex = absent;
export const longestGap = absent;
export const gapWarning = absent;
