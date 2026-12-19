// BranchPanes (src/gui/Layout/BranchPanes): the rail is the root of a tree. Which rail branches are open, side by side,
// and how deep each one is, is VIEW STATE; the fragment shows only the focused branch's .me path (#keys.twitch). A comma
// in an old link still reads (it opens those branches), but is never written.
import assert from 'node:assert/strict';
import { CHILD_KIND_LABEL, LEGACY_BRANCH_SEPARATOR, STEP_SEPARATOR, branchExpression, closeBranch, parseBranches, parseView, UNION, viewHash, pathOf, rememberWalks, setBranchPath, settleFocus, toggleBranch, type OpenBranch } from '../src/gui/Layout/BranchPanes/branchPath';
import { legacyKeysFragment, normalizeKeysPath, tagLabel, tagOf } from '../src/gui/All.This/Cleaker/Keys/keysPath';
import { WALLET_SAMPLE, addWalletChild, newChildIsData, walletNodeAt } from '../src/gui/All.This/Cleaker/Wallet/walletSample';
import { getBranchHover, setBranchHover, subscribeBranchHover } from '../src/gui/Layout/BranchPanes/branchHover';
import { trunkRoutes } from '../src/gui/Layout/BranchPanes/trunk';
import { DEFAULT_STAGE_THRESHOLDS, nextSiblingStage } from '../src/gui/Layout/BranchPanes/siblingStage';
import { SERVICE_DEFINITIONS } from '../src/gui/All.This/Cleaker/Keys/serviceKeyVault';
import { DEMO_ACCOUNT, MINE, WATCHING, addNetwork, balanceKey, formatWei, isEvmAddress, rpcLabel, thisWalletTree } from '../src/gui/All.This/Cleaker/Wallet/thisWalletTree';
import { addTarget, childId, foldLevel, groupNodes, pickLevel, resolveWalk, type LevelNodeBase } from '../src/gui/Layout/BranchPanes/branchPath';
import { branchPageHref, readStored, writeStored } from '../src/gui/Layout/BranchPanes/branchKept';
import { compactExpression, compactWalks, focusBranchNode, focusWalk, isOpenNode, normalizeWalks, toggleBranchNode, toggleWalk, walksOf } from '../src/gui/Layout/BranchPanes/branchPath';

let n = 0;
const eq = (a: unknown, b: unknown, m: string) => { assert.deepEqual(a, b, m); n += 1; };
const known = ['keys', 'wallet'];
const opts = { known, fallback: [{ id: 'keys', path: [] }], legacy: legacyKeysFragment };
const parse = (h: string) => parseBranches(h, opts);

// reading a fragment (several branches only from an old comma link)
eq(parse(''), [{ id: 'keys', path: [] }], 'no fragment: the page\'s own branch');
eq(parse('#keys'), [{ id: 'keys', path: [] }], 'Keys');
eq(parse('#keys,wallet'), [{ id: 'keys', path: [] }, { id: 'wallet', path: [] }], 'legacy comma link: both branches open');
eq(parse('#wallet,keys'), [{ id: 'wallet', path: [] }, { id: 'keys', path: [] }], 'read in the order the old link names them (the first is the focus)');
eq(parse('#keys/twitch,wallet/accounts/main'), [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: ['accounts', 'main'] }], 'each branch keeps its own depth');
eq(parse('#keys,keys/twitch'), [{ id: 'keys', path: [] }], 'a branch appears once');
eq(parse('#nope,wallet'), [{ id: 'wallet', path: [] }], 'unknown parts dropped');
eq(parse('#nope'), [{ id: 'keys', path: [] }], 'nothing known: the fallback');
eq(parse('#keys//twitch/'), [{ id: 'keys', path: ['twitch'] }], 'empty segments dropped');
// old links
eq(parse('#twitch'), [{ id: 'keys', path: ['twitch'] }], "the old '/keychain#twitch' links open Twitch's panel");
eq(parse('#services'), [{ id: 'keys', path: [] }], "'#services' is the Keys branch");
eq(parse('#add'), [{ id: 'keys', path: [] }], "'#add' (old) is just keys: Add key is a menu action, not a place");
eq(parse('#recover'), [{ id: 'keys', path: [] }], "'#recover' (old) is just keys");
eq(normalizeKeysPath(['add']), [], 'keys.add (old) normalizes to keys');
eq(normalizeKeysPath(['signing']), [], 'keys.signing (old) normalizes to keys');
eq(normalizeKeysPath(['key', 'abc']), [], 'keys.key.<id> (old) normalizes to keys');
eq(normalizeKeysPath(['facebook']), ['facebook'], 'keys.facebook stays');
eq(normalizeKeysPath(['facebook', 'extra']), ['facebook'], 'a step past the leaf is dropped');
eq(normalizeKeysPath([]), [], 'keys stays keys');
eq(parseBranches('#keys.add,wallet.accounts', { ...opts, normalize: { keys: normalizeKeysPath } }),
  [{ id: 'keys', path: [] }, { id: 'wallet', path: ['accounts'] }], 'an old keys.add inside a multi-branch fragment reads as keys, the other branch untouched');
eq(parse('#twitch,wallet'), [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: [] }], 'old link plus a branch');

// the fragment is the canonical view: the NRP union (+) of every open walk, the focus first
const two: OpenBranch[] = [{ id: 'keys', path: ['facebook'] }, { id: 'wallet', path: ['accounts', 'main'] }];
const pv = (h: string) => parseView(h, { known, legacy: legacyKeysFragment });
eq(viewHash({ open: [], focus: null }), '', 'nothing open, no fragment');
eq(viewHash({ open: two, focus: 'wallet' }), '#wallet.accounts.main+keys.facebook', 'two open: both in the fragment, the focused one first');
eq(viewHash({ open: two, focus: 'keys' }), '#keys.facebook+wallet.accounts.main', 'focus moves, the order follows');
eq(viewHash({ open: [{ id: 'keys', path: [] }, { id: 'wallet', path: [] }], focus: 'keys' }), '#keys+wallet', 'a branch open at its root is its bare id');
const many: OpenBranch[] = [{ id: 'keys', path: ['facebook'], walks: [['twitch'], ['facebook']] }, { id: 'wallet', path: ['ethereum', 'sepolia'], walks: [['ethereum', 'sepolia'], ['ethereum', 'mainnet'], ['bitcoin']] }];
eq(viewHash({ open: many, focus: 'keys' }), '#keys.facebook+keys.twitch+wallet.ethereum.sepolia+wallet.ethereum.mainnet+wallet.bitcoin', 'every open walk is one term; the focused walk leads');
eq(pv(viewHash({ open: many, focus: 'keys' })), { open: [{ id: 'keys', path: ['facebook'], walks: [['facebook'], ['twitch']] }, { id: 'wallet', path: ['ethereum', 'sepolia'], walks: [['ethereum', 'sepolia'], ['ethereum', 'mainnet'], ['bitcoin']] }], focus: 'keys' }, 'it reads back to the same view');
eq(pv(viewHash(pv('#wallet.bitcoin+keys.twitch')!)), pv('#wallet.bitcoin+keys.twitch'), 'canonical form is stable (read, write, read)');
eq(viewHash(pv('#wallet.bitcoin+keys.twitch')!), '#wallet.bitcoin+keys.twitch', 'the first term written is the focus read');
eq(pv(''), null, 'no fragment: nothing named (the kept view applies)');
eq(pv('#nothing.here'), null, 'nothing this page knows: nothing named');
eq(pv('#keys.facebook'), { open: [{ id: 'keys', path: ['facebook'], walks: [['facebook']] }], focus: 'keys' }, 'one term: one branch, one walk');
eq(pv('#keys.facebook')!.open.length, 1, 'the fragment is the whole view: a branch it does not name is closed');
eq(pv('#keys/facebook,wallet/accounts/main'), pv('#keys.facebook+wallet.accounts.main'), 'old links (slash, comma) read the same as the canonical form');
eq(viewHash(pv('#twitch,wallet')!), '#keys.twitch+wallet', 'an old link is rewritten to the canonical form');
eq(viewHash({ open: two, focus: 'keys' }).includes(LEGACY_BRANCH_SEPARATOR), false, 'a comma is never written');
eq(UNION, '+', "the union is NRP's own +, not a new operator");
eq(settleFocus(two, 'nope').focus, 'keys', 'focus on a closed branch falls to the first open one');
eq(settleFocus([], 'keys'), { open: [], focus: null }, 'nothing open: no focus');
eq(parse('#keys.twitch'), [{ id: 'keys', path: ['twitch'] }], 'keys.twitch');
eq([LEGACY_BRANCH_SEPARATOR, STEP_SEPARATOR], [',', '.'], 'the comma is legacy input only; one dot is one step');
eq(branchExpression({ id: 'keys', path: ['key', 'k.1'] }), 'keys.key.k%2E1', 'a step holding a dot is escaped');
eq(parse('#' + branchExpression({ id: 'keys', path: ['key', 'k.1'] })), [{ id: 'keys', path: ['key', 'k.1'] }], '…and reads back whole');
const tree: OpenBranch[] = [{ id: 'keys', path: ['key', 'k 1'] }, { id: 'wallet', path: ['accounts'] }];
eq(pv(viewHash({ open: tree, focus: 'keys' }))!.open.map((b) => b.path), [tree[0].path, tree[1].path], 'round trip with encoding');
eq(CHILD_KIND_LABEL, { secret: 'a secret', next: 'the next one', name: 'a name', address: 'an address' }, "each branch declares one of four kinds of child for '+ Add'");

// the rail toggles branches beside each other
const keysOnly: OpenBranch[] = [{ id: 'keys', path: ['twitch'] }];
const both = toggleBranch(keysOnly, 'wallet', known);
eq(both, [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: [] }], 'opening Wallet keeps Keys (and its open panel)');
eq(toggleBranch([{ id: 'wallet', path: [] }], 'keys', known).map((b) => b.id), ['keys', 'wallet'], 'opened in the rail\'s order');
eq(toggleBranch(both, 'wallet', known), keysOnly, 'Wallet again folds it back');
eq(toggleBranch(keysOnly, 'keys', known), [], 'the last open branch closes too (the page folds back to the icons)');
eq(toggleBranch(keysOnly, 'wallet', known, { wallet: ['accounts', 'main'] }), [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: ['accounts', 'main'] }], 'reopened walked as it was left');
eq(rememberWalks({ wallet: ['accounts'] }, keysOnly), { wallet: ['accounts'], keys: ['twitch'] }, 'a closed branch keeps its last walk');
eq(rememberWalks({ keys: ['grok'] }, [{ id: 'keys', path: [] }]), { keys: [] }, 'walking back up is remembered too');
eq(closeBranch(both, 'keys'), [{ id: 'wallet', path: [] }], 'closing a pane closes only that branch');
eq(closeBranch(keysOnly, 'keys'), [], '✕ may close the last one');

// depth inside one branch
const deeper = setBranchPath(both, 'wallet', ['accounts', '', 'main']);
eq(deeper, [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: ['accounts', 'main'] }], 'going deeper in Wallet leaves Keys');
eq(pathOf(deeper, 'wallet'), ['accounts', 'main'], 'path of a branch');
eq(pathOf(deeper, 'contacts'), [], 'closed branch: no path');

// the sample wallet tree unfolds step by step
eq(walletNodeAt(WALLET_SAMPLE, ['accounts', 'main'])?.label, 'Main', 'a wallet path reaches its node');
eq(walletNodeAt(WALLET_SAMPLE, ['accounts', 'gone']), null, 'a path that leaves the tree reaches nothing');
eq((WALLET_SAMPLE.children ?? []).map((c) => c.id), ['balances', 'accounts', 'cards', 'requests'], 'Wallet\'s first level');
eq(walletNodeAt(WALLET_SAMPLE, ['accounts', 'main'])?.children?.length, 3, 'Main holds its movements');
eq([newChildIsData(walletNodeAt(WALLET_SAMPLE, ['accounts', 'main'])!), newChildIsData(walletNodeAt(WALLET_SAMPLE, ['accounts'])!)], [true, false], 'a child under movements is data; under accounts, a place');

// siblings step back by the pane's room, with hysteresis (roomy 760, tight 420, margin 40)
eq(DEFAULT_STAGE_THRESHOLDS, { roomy: 760, tight: 420, margin: 40 }, 'thresholds');
eq(nextSiblingStage(null, 1100), 0, 'wide pane: siblings only dimmed');
eq(nextSiblingStage(null, 600), 1, 'half a screen: compact rows');
eq(nextSiblingStage(null, 360), 2, 'very tight: icons');
eq(nextSiblingStage(0, 740), 0, 'just under roomy: stays (margin)');
eq(nextSiblingStage(0, 700), 1, 'past the margin: compact');
eq(nextSiblingStage(1, 740), 1, 'coming back: not until roomy');
eq(nextSiblingStage(1, 760), 0, 'roomy again');
eq(nextSiblingStage(2, 450), 2, 'just over tight: stays icons');
eq(nextSiblingStage(2, 470), 1, 'past the margin: rows');
eq(nextSiblingStage(1, 410), 2, 'under tight: icons');
eq(nextSiblingStage(1, 0), 1, 'no measure: unchanged');

// paths stay direct (keys.<id>); groups are computed from each key's tag
eq(branchExpression({ id: 'keys', path: ['facebook'] }), 'keys.facebook', 'keys.facebook, no category level');
eq(SERVICE_DEFINITIONS.every((d) => typeof d.tag === 'string' && d.tag.length > 0), true, 'every key carries its tag');
const groups = groupNodes(SERVICE_DEFINITIONS.map((d) => ({ id: d.id, kind: 'leaf' as const, group: tagLabel(tagOf(d)) })));
eq(groups.find((g) => g.group === 'AI')?.nodes.map((d) => d.id), ['openai', 'grok'], 'AI = keys.* grouped by their tag');
eq(groups.reduce((s, g) => s + g.nodes.length, 0), SERVICE_DEFINITIONS.length, 'every key in exactly one group');
eq(groups.map((g) => g.group), ['Social', 'Payments', 'Messaging', 'Dev', 'AI'], 'groups in the order their tags first appear');
eq([tagLabel(tagOf({ tag: 'Gaming' })), tagLabel(tagOf({}))], ['Gaming', 'Other'], 'an unknown tag still groups; no tag is Other');
eq(tagOf({ tag: ' AI ' }), 'ai', 'tags normalised');

// one hover shared by the rail icon, the address segments and the pane
let heard = 0;
const off = subscribeBranchHover(() => { heard += 1; });
setBranchHover('wallet'); setBranchHover('wallet');
eq([getBranchHover(), heard], ['wallet', 1], 'hovering a branch is heard once by every view');
setBranchHover(null); off(); setBranchHover('keys');
eq([getBranchHover(), heard], ['keys', 2], 'unsubscribed views stop hearing it');
setBranchHover(null);

// one shared trunk: the routes share the spine x and the lane y, so they merge into one line
const icons = [{ id: 'keys', x: -17, y: 108 }, { id: 'wallet', x: -17, y: 156 }];
const side = trunkRoutes(icons, [{ id: 'keys', left: 0, top: 8 }, { id: 'wallet', left: 654, top: 8 }], false);
eq(side.routes.map((r) => r.d), ['M-17 108 H-9 V0 H14 V8', 'M-17 156 H-9 V0 H668 V8'], 'side by side: icon → spine → lane → stub');
eq([side.spineX, side.laneY], [-9, 0], 'one spine x and one lane y for every branch');
const stack = trunkRoutes(icons, [{ id: 'keys', left: 0, top: 8 }, { id: 'wallet', left: 0, top: 700 }], true);
eq(stack.routes.map((r) => r.d), ['M-17 108 H-9 V22 H0', 'M-17 156 H-9 V714 H0'], 'stacked: the spine runs down the left, stubs go right');
eq(trunkRoutes(icons.slice(0, 1), [{ id: 'keys', left: 0, top: 8 }], false).routes.length, 1, 'one branch: one route');
eq(trunkRoutes([], [{ id: 'keys', left: 0, top: 8 }], false).routes, [], 'no rail icon shown (rail collapsed): no lines');
const three = trunkRoutes([...icons, { id: 'contacts', x: -17, y: 200 }], [{ id: 'keys', left: 0, top: 8 }, { id: 'wallet', left: 400, top: 8 }, { id: 'contacts', left: 800, top: 8 }], false);
eq(new Set(three.routes.map((r) => r.d.split(' ')[2])).size, 1, 'N branches: still one spine');

// v8: one generic level for every branch (BranchLevel): children, a walk, + Add a child where you are
const wkids = (at: readonly string[]): LevelNodeBase[] => (walletNodeAt(WALLET_SAMPLE, at)?.children ?? [])
  .map((c) => ({ id: c.id, kind: c.children ? 'branch' : 'row' }));
eq(wkids([]).map((k) => k.id), ['balances', 'accounts', 'cards', 'requests'], "wallet's sections are its children (nodes), not tabs");
eq(resolveWalk(['accounts', 'main'], wkids).walked, ['accounts', 'main'], 'wallet.accounts.main walks like any path');
eq(resolveWalk(['accounts', 'main', 'salary'], wkids).walked, ['accounts', 'main'], 'a row (a movement) is data, not a step');
eq(resolveWalk(['nope', 'main'], wkids).walked, [], 'an unknown step ends the walk');
const kkids = (at: readonly string[]): LevelNodeBase[] => (at.length ? [] : [{ id: 'facebook', kind: 'leaf' }, { id: 'my-api', kind: 'leaf' }]);
eq(resolveWalk(['facebook', 'x'], kkids).walked, ['facebook'], 'a leaf ends the walk (keys.facebook)');
eq(addTarget(['accounts'], { id: 'accounts', kind: 'branch' }), ['accounts'], '+ Add at wallet.accounts creates under wallet.accounts');
eq(addTarget(['facebook'], { id: 'facebook', kind: 'leaf' }), [], '+ Add with keys.facebook open creates under keys (the leaf has no children)');
eq(addTarget([], null), [], '+ Add at the branch root creates under it');
eq(branchExpression({ id: 'wallet', path: ['accounts'] }), 'wallet.accounts', 'the panel names the level as the address does');
eq(branchExpression({ id: 'keys', path: ['meta.user'] }), 'keys.meta%2Euser', 'a dotted child name stays one step');
eq(groupNodes([{ id: 'a', kind: 'leaf', group: 'Social' }, { id: 'b', kind: 'leaf', group: 'AI' }, { id: 'c', kind: 'leaf', group: 'Social' }]).map((g) => [g.group, g.nodes.map((x) => x.id)]),
  [['Social', ['a', 'c']], ['AI', ['b']]], 'groups are derived from each node, in order of first appearance');
eq(groupNodes([{ id: 'a', kind: 'branch' }]).map((g) => g.group), [null], 'no groups: one plain list');
eq(childId('Travel fund', []), 'travel-fund', 'a new child gets an id from its name');
eq(childId('Main', ['main', 'main-2']), 'main-3', 'taken ids are not reused');
const added = addWalletChild(WALLET_SAMPLE, ['accounts'], 'Travel fund', '$0.00');
eq([added.id, walletNodeAt(added.root, ['accounts', 'travel-fund'])?.label], ['travel-fund', 'Travel fund'], '+ Add under wallet.accounts: a new account node, reachable as wallet.accounts.travel-fund');
eq(walletNodeAt(added.root, ['accounts', 'travel-fund'])?.children, [], 'a new account is a place (it can hold movements)');
eq(WALLET_SAMPLE.children?.find((c) => c.id === 'accounts')?.children?.length, 2, 'the sample tree itself is not mutated');
const mv = addWalletChild(WALLET_SAMPLE, ['accounts', 'main'], 'Rent', '−$5,000.00');
eq(walletNodeAt(mv.root, ['accounts', 'main'])?.children?.find((c) => c.id === 'rent')?.children, undefined, '+ Add under an account whose children are movements: a movement (data)');
eq(addWalletChild(WALLET_SAMPLE, ['nope'], 'x').id, null, '+ Add under a path that does not exist: nothing');
eq(normalizeKeysPath(['my-api']), ['my-api'], 'keys.<your own key group> stays');

// the Wallet tree from this.wallet: wallet.<type>.<network>.<address> (fixture shaped like its ethereum_default_networks.js)
const NETS = {
  mainnet: { chainId: 1, name: 'Ethereum Mainnet', rpcUrl: 'https://rpc.ankr.com/eth', explorer: 'https://etherscan.io', symbol: 'ETH' },
  bnb: { chainId: 56, name: 'BNB Smart Chain', rpcUrl: 'https://bsc-dataseed.binance.org/', symbol: 'BNB' },
  infuraMainnet: { chainId: 1, name: 'Ethereum Mainnet (Infura)', rpcUrlTemplate: 'https://mainnet.infura.io/v3/{API_KEY}', requiresApiKey: true, symbol: 'ETH' },
};
const PUBLIC = { mainnet: ['https://ethereum.publicnode.com', 'https://rpc.ankr.com/eth', 'https://mainnet.infura.io/v3/{INFURA_KEY}'] };
const tw = thisWalletTree(NETS, { mainnet: [DEMO_ACCOUNT] }, {});
eq(tw.children?.map((c) => c.id), ['ethereum', 'bitcoin', 'stellar'], "wallet's children are this.wallet's handler types");
eq(walletNodeAt(tw, ['bitcoin'])?.children, [], 'a type this.wallet does not implement is an empty place');
eq(walletNodeAt(tw, ['ethereum'])?.children?.map((c) => c.id), ['mainnet', 'bnb', 'infuraMainnet'], "wallet.ethereum's children are its networks");
eq(walletNodeAt(tw, ['ethereum', 'infuraMainnet'])?.status, 'chainId 1 · ETH · watch only · needs API key', 'a network that needs a key says so (and a mainnet, watch only)');
eq(walletNodeAt(tw, ['ethereum', 'mainnet', DEMO_ACCOUNT.address])?.label, DEMO_ACCOUNT.label, 'a watched address is wallet.ethereum.mainnet.<address>');
eq(walletNodeAt(tw, ['ethereum', 'mainnet', DEMO_ACCOUNT.address, 'balance'])?.status, '—', 'no read yet: no balance');
const read1 = thisWalletTree(NETS, { mainnet: [DEMO_ACCOUNT] }, { [balanceKey('mainnet', DEMO_ACCOUNT.address)]: { state: 'ok', value: '5.958', rpc: 'https://ethereum.publicnode.com', route: 'public' } });
eq(walletNodeAt(read1, ['ethereum', 'mainnet', DEMO_ACCOUNT.address, 'balance'])?.status, '5.958 ETH', 'a read balance shows in its symbol');
eq(walletNodeAt(read1, ['ethereum', 'mainnet', DEMO_ACCOUNT.address, 'rpc'])?.status, 'public RPC (fallback) · ethereum.publicnode.com', 'and where it was read from');
eq(formatWei('0x52b0a7710dc57172'), '5.9584', 'wei → ETH, 4 decimals at most, trailing zeros dropped');
eq(formatWei('0x0'), '0', 'zero');
eq(formatWei('0xde0b6b3a7640000'), '1', 'one ether');
eq([isEvmAddress(DEMO_ACCOUNT.address), isEvmAddress('0x123'), isEvmAddress('vitalik.eth')], [true, false, false], 'only a 0x + 40 hex address can be watched');
const an = addNetwork(NETS, 'Sepolia', 'https://ethereum-sepolia.publicnode.com');
eq([an.id, an.networks.sepolia?.rpcUrl, Object.keys(NETS).length], ['sepolia', 'https://ethereum-sepolia.publicnode.com', 3], '+ Add under wallet.ethereum: a network (addNetwork), the old map untouched');

// my accounts as this.wallet/eth derives them (its own tests cover the derivation: tests/eth.test.mjs); here only how they show
const d01 = [
  { index: 0, path: "m/44'/60'/0'/0/0", address: '0x9858EfFD232B4033E47d90003D41EC34EcaEda94' },
  { index: 1, path: "m/44'/60'/0'/0/1", address: '0x6Fac4D18c912343BF86fa7049364Dd4E424Ab9C0' },
];
const NETS2 = { sepolia: { chainId: 11155111, name: 'Sepolia Testnet', rpcUrl: 'https://ethereum-sepolia.publicnode.com', symbol: 'SepoliaETH', testnet: true }, ...NETS };
const tm = thisWalletTree(NETS2, { mainnet: [DEMO_ACCOUNT], sepolia: [DEMO_ACCOUNT] }, {}, d01);
eq(walletNodeAt(tm, ['ethereum', 'sepolia'])?.children?.map((c) => [c.id, c.group]), [['0', MINE], ['1', MINE], [DEMO_ACCOUNT.address, WATCHING]], 'on a testnet: my BIP44 accounts, then the watched ones');
eq(walletNodeAt(tm, ['ethereum', 'mainnet'])?.children?.map((c) => c.id), [DEMO_ACCOUNT.address], 'on a mainnet: watched addresses only — no keys, no real funds');
eq(walletNodeAt(tm, ['ethereum', 'mainnet'])?.status?.includes('watch only'), true, 'a mainnet says watch only');
eq(walletNodeAt(tm, ['ethereum', 'sepolia'])?.status?.includes('testnet'), true, 'a testnet says testnet');
eq(walletNodeAt(tm, ['ethereum', 'sepolia', '1', 'key'])?.status, "m/44'/60'/0'/0/1 · guardada cifrada en .me (stub)", 'its key row: the BIP44 path, and that .me keeps the phrase');
eq(walletNodeAt(tm, ['ethereum', 'sepolia', '1', 'address'])?.status, d01[1].address.slice(0, 6) + '…' + d01[1].address.slice(-4), 'its address row');
eq(walletNodeAt(tm, ['ethereum', 'mainnet', DEMO_ACCOUNT.address, 'key'])?.status, 'none — watching only', 'a watched address has no key');
eq(rpcLabel('http://127.0.0.1:7878/rpc?chain=mainnet', 'proxy'), 'wallet.crate proxy · 127.0.0.1:7878', 'the proxy is named as such');
eq(rpcLabel('https://ethereum.publicnode.com', 'public'), 'public RPC (fallback) · ethereum.publicnode.com', 'a public RPC is labelled as the fallback');
eq(rpcLabel('https://rpc.ankr.com/eth', 'network'), 'network RPC (fallback) · rpc.ankr.com', "the network's own RPC is labelled as a fallback too");
eq(walletNodeAt(thisWalletTree(NETS2, {}, {}, d01, () => false), ['ethereum', 'sepolia'])?.children, [], "the testnet rule is this.wallet's (passed in): no testnet, no accounts of mine");

eq(parseBranches('', { ...opts, fallback: [{ id: 'keys', path: ['add'] }], normalize: { keys: normalizeKeysPath } }), [{ id: 'keys', path: [] }], 'a remembered old walk (keys.add) is normalized too');


// a branch's open tree is a SET of walks: opening a node never closes another (free walk, not one path)
eq(normalizeWalks([['twitch'], ['twitch'], [], ['accounts'], ['accounts', 'main']]), [['twitch'], ['accounts', 'main']], 'walks: duplicates, empties and ancestors fold in');
let tgl = toggleWalk([['twitch']], ['facebook']);
eq(tgl, { walks: [['twitch'], ['facebook']], path: ['facebook'] }, 'opening a second card keeps the first open; the address shows the new one');
tgl = toggleWalk(tgl.walks, ['twitch']);
eq(tgl, { walks: [['facebook']], path: [] }, 'closing one card closes only it; the address goes to its parent');
const deep = toggleWalk(toggleWalk([['accounts', 'main']], ['accounts', 'savings']).walks, ['balances']);
eq(deep.walks, [['accounts', 'main'], ['accounts', 'savings'], ['balances']], 'at any depth: siblings deep down and a branch beside stay open');
eq(isOpenNode(deep.walks, ['accounts']), true, 'an ancestor of an open walk is open');
eq(toggleWalk(deep.walks, ['accounts']).walks, [['balances']], 'closing a branch closes what hangs under it, nothing beside it');
eq(toggleWalk(deep.walks, ['accounts', 'main']).walks, [['accounts'], ['accounts', 'savings'], ['balances']].filter((w) => w.join() !== 'accounts'), 'closing one deep child keeps its open sibling');
eq(walksOf({ path: ['twitch'] }), [['twitch']], 'a branch without walks has its path open (older kept views)');
const tb = toggleBranchNode([{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: ['accounts'] }], 'keys', ['facebook']);
eq(tb, [{ id: 'keys', path: ['facebook'], walks: [['twitch'], ['facebook']] }, { id: 'wallet', path: ['accounts'] }], 'one branch toggled, the other untouched');
eq(setBranchPath(tb, 'keys', []), [{ id: 'keys', path: [], walks: [['twitch']] }, tb[1]], 'the address walking back up closes only its own walk');

// the shortest line: a pane next to the rail that the icon is level with is entered straight across
const level = trunkRoutes(icons, [{ id: 'keys', left: 0, top: 8, bottom: 600 }, { id: 'wallet', left: 654, top: 8, bottom: 600 }], false);
eq(level.routes.map((r) => r.d), ['M-17 108 H0 M0 8 V600', 'M-17 156 H-9 V0 H654 V600'], 'side by side: keys straight in, wallet by the lane; each line goes on as its pane\'s left edge');
eq(trunkRoutes(icons, [{ id: 'keys', left: 0, top: 200, bottom: 600 }], false).routes[0].d, 'M-17 108 H0 M0 108 V600', 'icon above the pane next to the rail: straight across, its edge reaches up to meet it');
const levelStack = trunkRoutes(icons, [{ id: 'keys', left: 0, top: 8, bottom: 130 }, { id: 'wallet', left: 0, top: 135, bottom: 700 }], true);
eq(levelStack.routes.map((r) => r.d), ['M-17 108 H0 M0 8 V130', 'M-17 156 H0 M0 135 V700'], 'stacked: each icon level with its pane goes straight in, then along its edge');
const apart = trunkRoutes(icons, [{ id: 'keys', left: 0, top: 8 }, { id: 'wallet', left: 654, top: 8 }], false, { offset: 3 });
eq(apart.routes.map((r) => r.d), ['M-17 108 H-9 V0 H14 V8', 'M-17 156 H-12 V-3 H668 V8'], 'coloured lines on a shared way run side by side (3 px apart), not on top of each other');

// the compact form, for the eye (the address bar): shared prefixes once, forks in braces — the fragment stays canonical
eq(compactExpression('wallet', [['ethereum', 'mainnet'], ['ethereum', 'sepolia']]), 'wallet.ethereum.{mainnet, sepolia}', 'a fork is written once, its children in braces');
eq(compactExpression('keys', [['facebook'], ['twitch']]), 'keys.{facebook, twitch}', 'two leaves of one branch');
eq(compactExpression('keys', [['facebook']]), 'keys.facebook', 'one walk: just the path');
eq(compactExpression('wallet', []), 'wallet', 'open at its root: the bare branch');
eq(compactExpression('wallet', [['ethereum', 'sepolia'], ['bitcoin'], ['ethereum', 'mainnet']]), 'wallet.{ethereum.{sepolia, mainnet}, bitcoin}', 'forks nest, in the order the walks come (the focus first)');
eq(compactWalks([['a', 'b'], ['a', 'c']])[0].children.map((n) => n.path), [['a', 'b'], ['a', 'c']], 'every node knows its own walk (a click goes there)');
eq(compactExpression('keys', [['key', 'k.1']]), 'keys.key.k%2E1', 'a step holding a dot stays escaped');
// a step of the address clicked: that node is the address, what was below it closes, the rest stays
eq(focusWalk([['ethereum', 'sepolia'], ['ethereum', 'mainnet'], ['bitcoin']], ['ethereum']), { walks: [['ethereum'], ['bitcoin']], path: ['ethereum'] }, 'walking back up to a fork closes below it, keeps the sibling branch');
eq(focusWalk([['ethereum', 'sepolia'], ['bitcoin']], ['ethereum', 'sepolia']), { walks: [['ethereum', 'sepolia'], ['bitcoin']], path: ['ethereum', 'sepolia'] }, 'clicking an open leaf only focuses it');
eq(focusBranchNode([{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: [] }], 'wallet', []), [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: [], walks: [] }], 'another branch is untouched');

// the kept view (this device): what writeStored keeps, readStored gives back; a link to one branch lands beside it
{
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
  const opts = { known: ['keys', 'wallet', 'profile', 'contacts', 'chains'] };
  const view = { open: [{ id: 'keys', path: ['facebook'], walks: [['facebook']] }, { id: 'wallet', path: [] }], focus: 'keys' };
  writeStored('gui.branches:/keychain', { view, walks: {}, collapsed: ['wallet'] });
  const back = readStored('gui.branches:/keychain', () => []);
  eq(back.view.open.map((b) => b.id), ['keys', 'wallet'], 'the kept view comes back (it is read from where it is written)');
  eq(back.view.focus, 'keys', 'with its focus');
  eq(back.collapsed, ['wallet'], 'and what was folded');
  eq(branchPageHref('/keychain', 'profile', opts), '/keychain#profile+keys.facebook+wallet', '/profile opens beside what was open, focused');
  eq(branchPageHref('/keychain', 'keys', opts), '/keychain#keys.facebook+wallet', 'a branch already open is only focused');
  eq(branchPageHref('/elsewhere', 'chains', opts), '/elsewhere#chains', 'nothing kept: just that branch');
  mem.set('gui.branches:/old', JSON.stringify({ open: [{ id: 'wallet', path: ['ethereum'] }], focus: 'wallet' }));
  eq(readStored('gui.branches:/old', () => []).view.open.map((b) => b.id + ':' + b.path.join('.')), ['wallet:ethereum'], 'the older top-level form still reads');
}
console.log('branchPanes: ' + n + ' checks passed');

// v9: a chosen level folds to its path (the Address's rule); its ▾ is a select you can type in, and adds what is not there
{
  const ids = ['balances', 'accounts', 'cards', 'requests'];
  eq(foldLevel(ids, new Set()), { folded: false, others: 0 }, 'nothing chosen: every child shows');
  eq(foldLevel(ids, new Set(['accounts'])), { folded: true, others: 3 }, 'one chosen: only it stays, 3 behind the ▾');
  eq(foldLevel(ids, new Set(['cards', 'accounts'])).others, 2, 'two chosen (a free walk): both stay, 2 behind the ▾');
  eq(foldLevel(['only'], new Set(['only'])), { folded: true, others: 0 }, 'an only child: folded, nothing behind the ▾');
  const nets = [{ id: 'sepolia', label: 'Sepolia Testnet' }, { id: 'mainnet', label: 'Ethereum Mainnet' }, { id: 'bsc', label: 'BNB Smart Chain' }];
  eq(pickLevel(nets, '', true), { matches: nets, add: null }, 'nothing typed: every child, nothing to add');
  eq(pickLevel(nets, 'net', true).matches.map((k) => k.id), ['sepolia', 'mainnet'], 'typing filters by name');
  eq(pickLevel(nets, 'BSC', true).matches.map((k) => k.id), ['bsc'], 'and by id, ignoring case');
  eq(pickLevel(nets, 'net', true).add, 'net', 'a partial name is not a child: it can be added');
  eq(pickLevel(nets, 'sepolia testnet', true).add, null, 'an exact name is the child itself: nothing to add');
  eq(pickLevel(nets, '  Polygon ', true), { matches: [], add: 'Polygon' }, 'no match: the typed name (trimmed) is offered to add');
  eq(pickLevel(nets, 'Polygon', false).add, null, 'a level that accepts nothing offers no add');
}
console.log('branchPanes v9 fold: ok');
