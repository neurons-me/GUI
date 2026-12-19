# Declarative branches: the identity tree through the GUI document (proposal)

**Status:** proposal, 2026-12-18. Nothing here is implemented. It describes where the branch panes (Keys, Wallet, and the
other identity entries) should come from, and the order to get there. It follows
[Interface-Binding-Principle.md](Interface-Binding-Principle.md) and builds on [Tree-Projections.md](Tree-Projections.md)
§5.1 (one path model) instead of restating it.

## 1. What goes through the document today, and what does not

**Declared** in [GUI.document.json](src/runtime/GUI.document.json) and resolved by name:

- the pages: `GUI.window.layout.content.keychain` is `component: "Keys"`, `route: "/keychain"`, `needs: "monad"`;
  `content.wallet`, `content.profile`, `content.contacts` are `component: "PersonalEntry"`, `requires: "session"`;
- the shell reads them and resolves the name in `DOCUMENT_PAGES` (`Keys` -> `CleakerKeysView`,
  `PersonalEntry` -> a redirect to `/keychain#<entry>`).

**Written in code**, inside `CleakerKeysView` ([Namespace.tsx](src/react/session/Namespace.tsx)):

| What | Where it comes from now |
|---|---|
| Which branches exist, their order, icon, label | `PERSONAL_ENTRIES` ([IdentityIconRow.tsx](src/gui/All.This/Cleaker/IdentityIconRow.tsx)), a TS constant |
| What each branch draws | `contentOf(id)`, an `if` per branch |
| A level's children, leaf, what it accepts, its actions | the branch's adapter (`BranchAdapter`) in [KeysBranch.tsx](src/gui/All.This/Cleaker/Keys/KeysBranch.tsx) / [WalletBranch.tsx](src/gui/All.This/Cleaker/Wallet/WalletBranch.tsx) |
| The panes, levels, the ▾ select, + Add | `BranchPanes`, `BranchLevel`, `LevelPick`, composed by hand |
| The catalogs (which nodes a branch offers) | Keys: `SERVICE_DEFINITIONS` (Twitch, PayPal, …) in code, plus your own groups read from `.me`. Wallet: the networks from the this.wallet package (or a fixed sample). Profile: its fields, in code |

What is hard-coded is the **structure** (which branches, which nodes, what a level accepts). The **values** are not:

| Branch | Values come from |
|---|---|
| Keys | **not `.me`**: encrypted envelopes in the browser's `localStorage`, per namespace (serviceKeyVault.ts: PBKDF2 + AES-GCM under a passphrase; "Saved / Not set" from whether an envelope exists). Signing keys: the monad's keychain |
| Profile | `.me`, live (`readOwnerPath(username, "profile.<field>")`) |
| Chains | the monad (`ChainsView` through the session's transports) |
| Wallet | **nothing in `.me`**: a demo phrase generated in memory on load (lost on reload), watched addresses in memory; balances read live from a public RPC |
| Contacts | nothing yet |

None of this passes through `renderGuiDocumentPage` / `guiDocumentPartSpecs` / `renderNode`.

## 2. What that costs

1. **Two lists of branches.** The document declares `wallet`, `profile`, `contacts` as pages, and `PERSONAL_ENTRIES`
   declares them again as branches. They can drift (a page with no branch, a branch with no page).
2. **Nodes outside the tree.** The page is `GUI.window.layout.content.keychain`, but a level's nodes are
   `wallet.node.ethereum.sepolia` (Keys: `keychain.tile.twitch`) and an entry of the ▾ is
   `wallet.node.ethereum.sepolia.pick`: not under `GUI.window.…`. The
   inspector, search and hover sync do not see them as parts of the page.
3. **An app cannot add a branch.** A surface's own account (App-Keys-And-Personas.md §9: a wallet declared in
   FullTrailer) has no way in except editing `contentOf`. `mergeGuiDocument` already lets an app add pages; branches do
   not have the same door.
4. **What a level accepts is invisible to the declaration.** "Under `wallet.ethereum` you can add a network" lives only
   in a closure.

## 3. Proposal

The rule already stated for the document holds: it says **what** parts exist; it never holds a component, a value or a
secret. Components and data sources are registered in code **by name**; the document names them.

### 3.1 A branch is a part of the page

```jsonc
"keychain": {
  "label": "Keys", "component": "Keys", "route": "/keychain", "needs": "monad",
  "children": {
    "branches": {
      "component": "BranchPanes",
      "children": {
        "keys":   { "label": "Keys",   "icon": "key",                    "component": "Branch",
                    "props": { "source": "me.keys" } },
        "wallet": { "label": "Wallet", "icon": "account_balance_wallet", "component": "Branch",
                    "requires": "session", "props": { "source": "this.wallet", "tone": "wallet" } },
        "profile": { "label": "Profile", "icon": "person", "component": "Branch", "props": { "source": "me.profile" } }
      }
    }
  }
}
```

- The rail's identity entries and the panes both read this list. `PERSONAL_ENTRIES` becomes a projection of it
  (one source); the `/wallet`, `/profile` pages stay as aliases that open their branch.
- The page draws its content with `guiDocumentPartSpecs` + `renderNode`: the keychain page then **does** go through
  the mount. `BranchPanes` and `Branch` are entries of the registry, like `Keys` is today; as registrable components
  they follow the registry pattern (a `*.resolver.tsx` wired into `GuiRegistry.ts`, see AGENTS.md), so a spec can
  name them too.
- Node ids hang from the page: `GUI.window.layout.content.keychain.branches.wallet`, and a level's nodes below it
  (`….wallet.ethereum.sepolia`, its ▾ `….wallet.ethereum.pick`). Each also carries `data-me-path` with the `.me` path
  (`wallet.ethereum.sepolia`), as Tree-Projections §5.1 proposes, so the address, the rail and the panes share one key.

### 3.2 A source answers for the levels

`source` names a **branch source**, registered in code. It is today's `BranchAdapter`, split from the component:

| Source | Children of a path | Status |
|---|---|---|
| `me.<path>` | read from the kernel under that path (disclosure respected: a closed node is not listed) | new; Profile is the first case (already `.me`); Keys and Wallet are not in `.me` yet (see §8) |
| `this.wallet` | today's wallet adapter, unchanged (in-memory, testnet only) | moved, not rewritten |
| an app's own | registered by the app's module (Modules-Plan.md step 1) | later |

The wallet keeps its in-memory model until it has a place in `.me` (App-Keys-And-Personas.md §9 is where that is
decided). The proposal does not pretend otherwise: `source` says which one a branch uses.

### 3.3 What a level accepts is declared; its form is registered

```jsonc
"wallet": { "component": "Branch", "props": { "source": "this.wallet",
  "accepts": [
    { "at": "ethereum",          "kind": "name",    "noun": "network",         "form": "NetworkForm" },
    { "at": "ethereum.*testnet", "kind": "next",    "noun": "next account",    "form": "NextAccountForm" },
    { "at": "ethereum.*",        "kind": "address", "noun": "watched address", "form": "WatchAddressForm" }
  ] } }
```

- `at` is a path pattern under the branch (`*` = one step). The ▾ select's "+ Add «name»" and the level menu's + Add
  read the same list; the typed name is passed to the form, as now.
- A form is code with behaviour (validation, derivation, a secret field): registered by name, never in the document.
- Whether a level accepts a child may depend on data (`*testnet` above: a testnet vs a mainnet). That predicate lives in
  the source, which the document names; the document does not grow a query language. If a pattern cannot say it, the
  source says it (`accepts(at)` stays available as the fallback).

### 3.4 The two conditions of the binding principle, applied

1. **Rendering writes nothing.** Opening a branch, a level, the ▾ or the + Add panel only reads. A write happens on
   the form's explicit submit.
2. **A declaration grants nothing.** Declaring `accepts` shows a control; the resource still authorizes the write
   (the monad for `.me`, this.wallet's own rules for the wallet). Declaring a branch with `source: "me.keys"` does not
   make anything readable that the kernel would not disclose to this session.

## 4. What does not change

- `BranchPanes`, `BranchLevel`, `LevelPick`, the fold rule (`foldLevel`), the ▾ filter (`pickLevel`), the URL fragment
  (`#wallet.ethereum.sepolia+keys.twitch`) and its tests.
- The pages' routes, and `/wallet` -> `/keychain#wallet`.
- Where the data lives today (the vault, this.wallet's memory).

## 5. Order (each step testable on its own)

1. **Ids and `data-me-path`.** Put a level's nodes under the page's id and add `data-me-path`. No behaviour change;
   tests: every level node's `data-gui-node-id` starts with `GUI.window.layout.content.keychain.branches.`.
2. **One list of branches.** Declare `branches` in the document; derive `PERSONAL_ENTRIES` from it; keep the constant
   as a fallback for a document without it (old documents). Test: the rail, the capsule and the panes list the same
   ids as the document, in its order.
3. **Sources by name.** Split `BranchAdapter` into a registered source (`this.wallet`, `me.keys`) and the `Branch`
   component; `contentOf` disappears. Test: a document naming an unknown source draws "no source `x`" (like
   `renderGuiDocumentPage`'s warning), not a blank pane.
4. **The page through the mount.** `CleakerKeysView` draws `guiDocumentPartSpecs(keychain)`. Test: removing `wallet`
   from the document removes the pane and its rail entry, with no code change.
5. **`accepts` in the document.** Move the wallet's three specs; keep `accepts(at)` on the source as the fallback.
   Test: the ▾'s "+ Add" appears exactly where a declared pattern (or the source) accepts.
6. **An app adds a branch** through `mergeGuiDocument` (after Modules-Plan.md step 1). Test: an extension cannot
   replace a base branch's `source` (same rule as a page's `component`).

## 6. Open

- **Who says what a node accepts: the document, or `.me`?** For `.me` branches, the kernel could declare it (a schema
  on the path), and the document would only point at it. This proposal starts in the document because the wallet is not
  in `.me`; it may move.
- **`me.<path>` reads** need the kernel's listing of a path's children with disclosure (closed nodes absent). Which
  call that is (local kernel vs NRP to the monad) is not settled here.
- **Profile, contacts, chains** have no levels yet ("Nothing under profile yet"). Declaring them as branches is cheap;
  what their sources are is not.
- **Per-surface accounts** (§9 of App-Keys-And-Personas.md) would be a branch an app declares with its own source;
  that waits for that section's open questions.

## 7. Negative tests (to write with the steps)

- N1: a branch declared in the document with no registered source draws a stated error, never another branch's data.
- N2: an extension document cannot change the `source` or the `component` of a base branch.
- N3: rendering the keychain page with every branch open performs no write (no POST / kernel write recorded).
- N4: a `me.<path>` branch lists no child that the kernel reports as closed for this session.
- N5: `accepts` declared on a level does not let a form write where the resource refuses: the refusal is shown, the
  tree is unchanged.

## 8. Decision 2026-12-18: everything in `.me`, written as `me.<path>(value)`

The owner decided: the identity tree is `.me`, read and written the way the LLMS pages do it -- the state lives in the
kernel, a write is `me.a.b(value)` (or an operator: `me.a["_"](key)`, `me.a["="](name, expr)`, `me.a["-"](key)`), a
read is `me("a.b")`, a derived value explains itself with `me.explain("a.b")`, and the view draws what the kernel
returns. No branch keeps its own store. This replaces §3.2's "sources": there is one source, the kernel.

### 8.1 What is in `.me` today (checked in the code, 2026-12-18)

| Branch | Where its data is now | Moves to |
|---|---|---|
| Profile | `.me`, through the session (`<owner>.cleaker.profile.<field>`) | already there |
| Chains | the monad (`ChainsView`) | already the namespace's ledger |
| Contacts | nothing | `me.contacts.<handle>…` |
| Wallet | React state in memory (demo phrase, networks, watched addresses) | `me.wallet.…` |
| Keys | encrypted envelopes in `localStorage`, per namespace | `me.keys.…` under a secret scope |

So "pure `me.x(v)`" is a migration for Keys and Wallet, not a rename.

### 8.2 The tree as `.me` paths

```ts
// public structure (names, what kind of thing, where it is) -- readable as the tree
me.wallet.ethereum.sepolia.rpc("https://…");          // a network
me.wallet.ethereum.sepolia.accounts[0].address("0x…"); // derived from the phrase, public by nature
me.wallet.ethereum.mainnet.watch.savings.address("0x…");
me.contacts.ana.handle("ana.cleaker.me");   // NOT public by default: see 8.5

// secrets: the value sits under a scope, the name it belongs to does not
me.wallet.phrase["_"](key);   me.wallet.phrase.words("…");     // never shown, never logged
me.keys.twitch.tag("social");
me.keys.twitch.fields["_"](key); me.keys.twitch.fields.clientSecret("…");
```

- The branch view lists a node's children with `me("<path>")` and draws each child; the ▾ select filters them; its
  "+ Add «name»" proposes a write `me.<path>.<name>(…)` that the form completes and submits (render never writes).
- A derived node (a balance total, an "expires in") is a `["="]` derivation and shows its `explain()`, as LLMS does.
- Balances read live from an RPC are a view over the chain, not a write: they are not stored in `.me` on render.

### 8.3 Two things to decide before moving secrets

1. **A secret scope cannot list itself (A0).** `me("keys")` under `me.keys["_"](k)` is `undefined`, even for the owner.
   Two ways to keep a tree:
   - **(a) names public, values sealed** (sketched above): `me.keys.twitch` exists publicly, its `fields` scope holds
     the values. Anyone who can read the namespace learns that a Twitch key exists. Today that fact is only on this
     device.
   - **(b) an index inside the scope**: `me.keys["_"](k)`, and a leaf `me.keys.index([...names])` the owner reads by
     its full path; guests see nothing at all. Each write keeps the index in step (a kernel-side helper, not the UI).
   Recommendation: (b) for Keys (what services someone holds is private), (a) for Wallet networks and public
   addresses (public by nature).
2. **Custody moves.** Today the Keys envelopes never leave the browser. In `.me` they are written to the namespace's
   kernel, which the monad persists (encrypted under the scope key). That is a change of who holds the ciphertext
   (Identity-Custody-Contract.md; App-Keys-And-Personas.md §6). Alternative: a device-only `.me` (`<Me>` local kernel)
   for secrets, synced later. To decide explicitly, not by implementation.

### 8.4 Corrections (review, 2026-12-18)

- **Contacts are not public.** An address book reveals personal relations. Who can read `me.contacts` is decided
  before real contacts go there; until then step 1 uses test contacts only.
- **A public address does not make the wallet public.** Linking several addresses to an identity discloses more than
  each address does. The wallet's visibility is decided on its own, not inferred from "addresses are public".
- **Writing `["_"]` does not prove a secret is protected.** Before Keys moves: who encrypts, who can decrypt, and how
  access is recovered. Out of step 1.
- **A generic tree is not a generic form.** Reading, navigation and search are shared; each kind of data keeps its own
  validation and its own form (a profile field is not a contact is not a network).

### 8.5 Order

1. **The branch reads the kernel** (dev-env only). One generic branch that lists `me(<path>)`; the ▾ select keeps its
   search and "+ Add": typing only filters or prepares the form, saving is the write. Profile first, on its current
   schema; then Contacts, with its visibility stated and test contacts only. Each kind keeps its form. Tests: a saved
   value persists across a reload (sign in again, it is there); rendering performs no write (N3). Keys, Wallet and any
   migration are a separate change.
2. **Wallet's public part in `.me`**: networks, derived and watched addresses. Its phrase stays in memory until 3.
3. **Secrets**, after §8.3 is decided: Keys and the wallet phrase under `["_"]`. A one-time, explicit migration of the
   `localStorage` envelopes (the old ones kept until the user removes them), never silent.
4. **Remove the adapters and catalogs as trees**: `SERVICE_DEFINITIONS` stays only as presets for "+ Add" (what a
   Twitch key's fields are), not as the list of what exists.
5. Then §5's document steps (ids, one list of branches, the page through the mount) on top of a single source.
