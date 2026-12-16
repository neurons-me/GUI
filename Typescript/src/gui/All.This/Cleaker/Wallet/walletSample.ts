// walletSample.ts — SAMPLE data for the Wallet branch. There is no wallet store or API in this.gui yet (/wallet only
// draws PersonalEntryPage's empty placeholder), so the branch shows this small made-up tree, labelled as sample, to
// show how the tree unfolds. Replace it with the real source when there is one; the shape is all WalletBranch needs.
import { childId } from '../../../Layout/BranchPanes/branchPath';
export interface WalletNode {
  id: string;
  label: string;
  icon?: string;
  /** One line under the label: a balance, a masked number, an amount. */
  status?: string;
  tone?: 'in' | 'out' | 'muted';
  /** A derived heading among siblings (mine / watching), never a step of the path. */
  group?: string;
  children?: WalletNode[];
}

export const WALLET_SAMPLE: WalletNode = {
  id: 'wallet', label: 'Wallet', icon: 'account_balance_wallet',
  children: [
    { id: 'balances', label: 'Balances', icon: 'savings', status: '3 currencies', children: [
      { id: 'mxn', label: 'MXN', icon: 'payments', status: '$12,480.00' },
      { id: 'usd', label: 'USD', icon: 'attach_money', status: '$640.25' },
      { id: 'eth', label: 'ETH', icon: 'currency_bitcoin', status: '0.84' },
    ] },
    { id: 'accounts', label: 'Accounts', icon: 'account_balance', status: '2 accounts', children: [
      { id: 'main', label: 'Main', icon: 'account_balance', status: 'Checking ···4821 · $9,860.00', children: [
        { id: 'salary', label: 'Salary', icon: 'south_west', status: '+$18,000.00', tone: 'in' },
        { id: 'music', label: 'Music subscription', icon: 'north_east', status: '−$129.00', tone: 'out' },
        { id: 'store', label: 'Corner store', icon: 'north_east', status: '−$86.50', tone: 'out' },
      ] },
      { id: 'savings', label: 'Savings', icon: 'savings', status: '···1190 · $2,620.00', children: [
        { id: 'transfer', label: 'From Main', icon: 'south_west', status: '+$1,000.00', tone: 'in' },
      ] },
    ] },
    { id: 'cards', label: 'Cards', icon: 'credit_card', status: '1 card', children: [
      { id: 'debit', label: 'Debit', icon: 'credit_card', status: '···0042 · linked to Main' },
    ] },
    { id: 'requests', label: 'Requests', icon: 'request_quote', status: '1 open', children: [
      { id: 'dinner', label: 'Split · Dinner', icon: 'group', status: '+$350.00', tone: 'in' },
    ] },
  ],
};

/** The node at `at` (the root for []), or null when the path leaves the tree. */
export function walletNodeAt(root: WalletNode, at: readonly string[]): WalletNode | null {
  let node: WalletNode | undefined = root;
  for (const id of at) node = node?.children?.find((c) => c.id === id);
  return node ?? null;
}

/** A child made under `parent` is data (a movement) when its siblings are all data, else a place (an account). */
export const newChildIsData = (parent: WalletNode): boolean => Boolean(parent.children?.length) && parent.children!.every((c) => !c.children);

/**
 * A new child under `at` (a new tree: nothing is mutated). It is data like its siblings when they are all data
 * (a movement under an account), else a place that can hold children of its own (an account under accounts).
 * Returns the root unchanged when `at` does not exist.
 */
export function addWalletChild(root: WalletNode, at: readonly string[], label: string, status?: string): { root: WalletNode; id: string | null } {
  const parent = walletNodeAt(root, at);
  if (!parent) return { root, id: null };
  const siblings = parent.children ?? [];
  const id = childId(label, siblings.map((c) => c.id));
  const asData = newChildIsData(parent);
  const child: WalletNode = asData
    ? { id, label, icon: 'circle', ...(status ? { status } : {}) }
    : { id, label, icon: 'folder', ...(status ? { status } : {}), children: [] };
  const rebuild = (node: WalletNode, depth: number): WalletNode => {
    if (depth === at.length) return { ...node, children: [...(node.children ?? []), child] };
    return { ...node, children: (node.children ?? []).map((c) => (c.id === at[depth] ? rebuild(c, depth + 1) : c)) };
  };
  return { root: rebuild(root, 0), id };
}
