// BranchPanes (src/gui/Layout/BranchPanes): the rail is the root of a tree. Which rail branches are open, side by side,
// and how deep each one is, is VIEW STATE; the fragment shows only the focused branch's .me path (#keys.twitch). A comma
// in an old link still reads (it opens those branches), but is never written.
import assert from 'node:assert/strict';
import { CHILD_KIND_LABEL, LEGACY_BRANCH_SEPARATOR, STEP_SEPARATOR, applyFragment, branchExpression, closeBranch, focusHash, parseBranches, pathOf, rememberWalks, setBranchPath, settleFocus, toggleBranch, type OpenBranch } from '../src/gui/Layout/BranchPanes/branchPath';
import { legacyKeysFragment, normalizeKeysPath, tagLabel, tagOf } from '../src/gui/All.This/Cleaker/Keys/keysPath';
import { WALLET_SAMPLE, addWalletChild, newChildIsData, walletNodeAt } from '../src/gui/All.This/Cleaker/Wallet/walletSample';
import { getBranchHover, setBranchHover, subscribeBranchHover } from '../src/gui/Layout/BranchPanes/branchHover';
import { trunkRoutes } from '../src/gui/Layout/BranchPanes/trunk';
import { DEFAULT_STAGE_THRESHOLDS, nextSiblingStage } from '../src/gui/Layout/BranchPanes/siblingStage';
import { SERVICE_DEFINITIONS } from '../src/gui/All.This/Cleaker/Keys/serviceKeyVault';
import { DEMO_ACCOUNT, MINE, WATCHING, addNetwork, balanceKey, formatWei, isEvmAddress, isTestnet, proxyUrl, rpcCandidates, rpcLabel, thisWalletTree, withSepolia } from '../src/gui/All.This/Cleaker/Wallet/thisWalletTree';
import { BIP44_ACCOUNT_PATH, GAP_LIMIT, bip44Path, deriveAccount, deriveAccounts, gapWarning, generateWalletMnemonic, hideIndex, isValidMnemonic, longestGap, nextAccount, reshowIndex, visibleIndexes } from '../src/gui/All.This/Cleaker/Wallet/bip44Accounts';
import { addTarget, childId, groupNodes, resolveWalk, type LevelNodeBase } from '../src/gui/Layout/BranchPanes/branchPath';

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

// back to the fragment: ONE .me path, the focused branch's; open branches are view state, never joined with a comma
const two: OpenBranch[] = [{ id: 'keys', path: ['facebook'] }, { id: 'wallet', path: ['accounts', 'main'] }];
eq(focusHash({ open: [], focus: null }), '', 'nothing open, no fragment');
eq(focusHash({ open: two, focus: 'wallet' }), '#wallet.accounts.main', 'two open, the fragment is the focused one');
eq(focusHash({ open: two, focus: 'keys' }), '#keys.facebook', 'focus moves, the fragment follows');
eq(focusHash({ open: two, focus: null }), '#keys.facebook', 'no focus: the first open branch');
eq(focusHash({ open: two, focus: 'wallet' }).includes(LEGACY_BRANCH_SEPARATOR), false, 'a comma is never written');
eq(parse('#keys.facebook'), [{ id: 'keys', path: ['facebook'] }], 'the .me form reads back');
eq(parse('#keys/facebook,wallet/accounts/main'), parse('#keys.facebook,wallet.accounts.main'), 'the older slash form still reads the same');
// an old comma link: both open, the first focused, then the address is rewritten to that one path
const legacyView = applyFragment({ open: [{ id: 'keys', path: [] }], focus: 'keys' }, parse('#wallet.accounts,keys.twitch'), known);
eq(legacyView, { open: [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: ['accounts'] }], focus: 'wallet' }, 'legacy comma link: both open at their paths, the first named is focused');
eq(focusHash(legacyView), '#wallet.accounts', '…and normalizes to the focused path only');
eq(applyFragment({ open: two, focus: 'keys' }, [], known), { open: two, focus: 'keys' }, 'a fragment naming nothing leaves the view as it is');
eq(applyFragment({ open: two, focus: 'keys' }, [{ id: 'wallet', path: ['accounts'] }], known), { open: [two[0], { id: 'wallet', path: ['accounts'] }], focus: 'wallet' }, 'a fragment for one branch sets its path and keeps the others open');
eq(settleFocus(two, 'nope').focus, 'keys', 'focus on a closed branch falls to the first open one');
eq(settleFocus([], 'keys'), { open: [], focus: null }, 'nothing open: no focus');
eq(parse('#keys.twitch'), [{ id: 'keys', path: ['twitch'] }], 'keys.twitch');
eq([LEGACY_BRANCH_SEPARATOR, STEP_SEPARATOR], [',', '.'], 'the comma is legacy input only; one dot is one step');
eq(branchExpression({ id: 'keys', path: ['key', 'k.1'] }), 'keys.key.k%2E1', 'a step holding a dot is escaped');
eq(parse('#' + branchExpression({ id: 'keys', path: ['key', 'k.1'] })), [{ id: 'keys', path: ['key', 'k.1'] }], '…and reads back whole');
const tree: OpenBranch[] = [{ id: 'keys', path: ['key', 'k 1'] }, { id: 'wallet', path: ['accounts'] }];
eq(parse(focusHash({ open: tree, focus: 'keys' })), [tree[0]], 'round trip with encoding');
eq(CHILD_KIND_LABEL, { secret: 'a secret', next: 'the next one', name: 'a name', address: 'an address' }, "each branch declares one of four kinds of child for '+ Add'");

// the rail toggles branches beside each other
const keysOnly: OpenBranch[] = [{ id: 'keys', path: ['twitch'] }];
const both = toggleBranch(keysOnly, 'wallet', known);
eq(both, [{ id: 'keys', path: ['twitch'] }, { id: 'wallet', path: [] }], 'opening Wallet keeps Keys (and its open panel)');
eq(toggleBranch([{ id: 'wallet', path: [] }], 'keys', known).map((b) => b.id), ['keys', 'wallet'], 'opened in the rail\'s order');
eq(toggleBranch(both, 'wallet', known), keysOnly, 'Wallet again folds it back');
eq(toggleBranch(keysOnly, 'keys', known), keysOnly, 'the last open branch stays');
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
eq(rpcCandidates('mainnet', NETS.mainnet, PUBLIC), [{ url: 'https://rpc.ankr.com/eth', route: 'public' }, { url: 'https://ethereum.publicnode.com', route: 'public' }], "no proxy: its own rpcUrl, then this.wallet's public list, without key templates — all public");
eq(rpcCandidates('infuraMainnet', NETS.infuraMainnet, PUBLIC), [], 'a key-only network has nothing to read from');
eq([isEvmAddress(DEMO_ACCOUNT.address), isEvmAddress('0x123'), isEvmAddress('vitalik.eth')], [true, false, false], 'only a 0x + 40 hex address can be watched');
const an = addNetwork(NETS, 'Sepolia', 'https://ethereum-sepolia.publicnode.com');
eq([an.id, an.networks.sepolia?.rpcUrl, Object.keys(NETS).length], ['sepolia', 'https://ethereum-sepolia.publicnode.com', 3], '+ Add under wallet.ethereum: a network (addNetwork), the old map untouched');

// the wallet's own BIP39 phrase, standard BIP44 accounts (bip44Accounts.ts, ethers v6): same phrase, same addresses as MetaMask
const ABANDON = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const ZOO24 = 'zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo vote';
eq(BIP44_ACCOUNT_PATH + '/0', "m/44'/60'/0'/0/0", "standard Ethereum path m/44'/60'/0'/0/i");
eq(bip44Path(2), "m/44'/60'/0'/0/2", 'path of index 2');
eq(deriveAccount(ABANDON, 0).address, '0x9858EfFD232B4033E47d90003D41EC34EcaEda94', "BIP39 test mnemonic at m/44'/60'/0'/0/0: the known vector (the same one MetaMask shows)");
const abandon3 = deriveAccounts(ABANDON, [0, 1, 2]);
eq(abandon3.map((d) => d.address), ['0x9858EfFD232B4033E47d90003D41EC34EcaEda94', '0x6Fac4D18c912343BF86fa7049364Dd4E424Ab9C0', '0xb6716976A3ebe8D39aCEB04372f22Ff8e6802D7A'], 'indices 1 and 2 match the library output (ethers HDNodeWallet.fromPhrase at m/44\'/60\'/0\'/0/i)');
eq(abandon3.map((d) => d.path), ["m/44'/60'/0'/0/0", "m/44'/60'/0'/0/1", "m/44'/60'/0'/0/2"], 'each account carries its BIP44 path');
eq(Object.keys(abandon3[0]).sort(), ['address', 'index', 'path'], 'no private key leaves the derivation: { index, path, address } only');
const phrase24 = generateWalletMnemonic();
eq([phrase24.split(' ').length, isValidMnemonic(phrase24), isValidMnemonic(ABANDON), isValidMnemonic(phrase24.replace(/^\w+/, 'zzzz'))], [24, true, true, false], 'a new phrase is 24 valid words; a changed word is rejected');
eq(generateWalletMnemonic() !== phrase24, true, 'each phrase is random, not derived from anything');
eq(generateWalletMnemonic(12).split(' ').length, 12, 'a 12-word phrase is also available');
eq(deriveAccounts(phrase24, [0, 5]), deriveAccounts(phrase24, [0, 5]), '24 words: the same phrase gives the same addresses, always (recoverable from the phrase alone)');
eq(deriveAccount(phrase24, 5).address, deriveAccounts(phrase24, [3, 5])[1].address, 'an index does not depend on which others were derived');
eq(deriveAccount(phrase24, 0).address !== deriveAccount(generateWalletMnemonic(), 0).address, true, 'another phrase: another address');
const zoo = deriveAccount(ZOO24, 0);
eq([isValidMnemonic(ZOO24), /^0x[0-9a-fA-F]{40}$/.test(zoo.address), zoo.address], [true, true, deriveAccount(ZOO24, 0).address], 'a known 24-word phrase (the BIP39 all-zoo vector) derives a valid, stable address');
let ix = { next: 1, hidden: [] as number[] };
ix = nextAccount(ix).state; ix = nextAccount(ix).state;
eq(visibleIndexes(ix), [0, 1, 2], '+ Add: the next index');
ix = hideIndex(ix, 1);
eq([visibleIndexes(ix), nextAccount(ix).index], [[0, 2], 3], 'hide = out of view; the hidden index is never reissued');
eq(visibleIndexes(reshowIndex(ix, 1)), [0, 1, 2], 'recycle = show the same index again');
// the BIP44 gap limit: 20 consecutive hidden or unused indexes and a standard wallet recovering the phrase may stop scanning
eq(GAP_LIMIT, 20, 'BIP44 gap limit');
const many = (n: number, hidden: number[] = []) => ({ next: n, hidden });
eq([longestGap(many(19), new Set()), gapWarning(many(19), new Set())], [19, false], '19 unused in a row: fine');
eq([longestGap(many(20), new Set()), gapWarning(many(20), new Set())], [20, true], '20 unused in a row: warn');
eq(gapWarning(many(20), new Set([0])), false, 'index 0 used: the run after it is 19');
eq(gapWarning(many(21), new Set([0])), true, '…and 20 after it warns');
eq(gapWarning(many(25, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]), new Set([20, 21, 22, 23, 24])), true, 'hidden indexes count as a gap even when the later ones are used');
eq(gapWarning(many(30), new Set([5, 10, 15, 20, 25])), false, 'used accounts keep the runs short');
const d01 = deriveAccounts(ABANDON, [0, 1]);
const NETS2 = withSepolia(NETS);
const tm = thisWalletTree(NETS2, { mainnet: [DEMO_ACCOUNT], sepolia: [DEMO_ACCOUNT] }, {}, d01);
eq(Object.keys(NETS2)[0], 'sepolia', 'Sepolia is the default (first) network');
eq([isTestnet(NETS2.sepolia), isTestnet(NETS2.mainnet), isTestnet(NETS2.bnb), isTestnet({ name: 'BNB Testnet', chainId: 97 })], [true, false, false, true], 'testnets are told apart (chainId or flag)');
eq(walletNodeAt(tm, ['ethereum', 'sepolia'])?.children?.map((c) => [c.id, c.group]), [['0', MINE], ['1', MINE], [DEMO_ACCOUNT.address, WATCHING]], 'on a testnet: my BIP44 accounts, then the watched ones');
eq(walletNodeAt(tm, ['ethereum', 'mainnet'])?.children?.map((c) => c.id), [DEMO_ACCOUNT.address], 'on a mainnet: watched addresses only — no keys, no real funds');
eq(walletNodeAt(tm, ['ethereum', 'mainnet'])?.status?.includes('watch only'), true, 'a mainnet says watch only');
eq(walletNodeAt(tm, ['ethereum', 'sepolia'])?.status?.includes('testnet'), true, 'a testnet says testnet');
eq(walletNodeAt(tm, ['ethereum', 'sepolia', '1', 'key'])?.status, "m/44'/60'/0'/0/1 · guardada cifrada en .me (stub)", 'its key row: the BIP44 path, and that .me keeps the phrase');
eq(walletNodeAt(tm, ['ethereum', 'sepolia', '1', 'address'])?.status, d01[1].address.slice(0, 6) + '…' + d01[1].address.slice(-4), 'its address row');
eq(walletNodeAt(tm, ['ethereum', 'mainnet', DEMO_ACCOUNT.address, 'key'])?.status, 'none — watching only', 'a watched address has no key');
eq(proxyUrl('http://127.0.0.1:7878/rpc', 'mainnet'), 'http://127.0.0.1:7878/rpc?chain=mainnet', "this.wallet's proxyBase rule: /rpc?chain=<network>");
const viaProxy = rpcCandidates('mainnet', NETS.mainnet, PUBLIC, 'http://127.0.0.1:7878/rpc');
eq(viaProxy[0], { url: 'http://127.0.0.1:7878/rpc?chain=mainnet', route: 'proxy' }, 'the wallet.crate proxy is tried first');
eq(viaProxy.slice(1).every((c) => c.route === 'public'), true, 'the public RPCs follow, as the fallback');
eq(rpcLabel('http://127.0.0.1:7878/rpc?chain=mainnet', 'proxy'), 'wallet.crate proxy · 127.0.0.1:7878', 'the proxy is named as such');
eq(rpcLabel('https://ethereum.publicnode.com', 'public'), 'public RPC (fallback) · ethereum.publicnode.com', 'a public RPC is labelled as the fallback');

eq(parseBranches('', { ...opts, fallback: [{ id: 'keys', path: ['add'] }], normalize: { keys: normalizeKeysPath } }), [{ id: 'keys', path: [] }], 'a remembered old walk (keys.add) is normalized too');

console.log('branchPanes: ' + n + ' checks passed');
