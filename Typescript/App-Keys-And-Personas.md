# App keys and personas: three levels of signing (proposal)

**Status:** proposal, 2026-12-17. Not normative and not implemented. It authorizes no code change or deployment.

It extends [Agent-Protocol.md](Agent-Protocol.md), which today signs every v2 proof with the agent key and puts
`identityHash` and `keyId` in it. It follows [Interface-Binding-Principle.md](Interface-Binding-Principle.md):
*capabilities, not credential paths*.

## 1. The problem

Two problems with what exists today:

1. **Apps would name credential paths.** If an app asks for `me.keys.netget`, it fixes one account to one path.
   A person with two accounts on that app has nowhere to put the second one. The app also learns how the person's tree
   is laid out. This was already discarded (Interface-Binding-Principle, "Discarded": `requires: me.keys.<x>`).
2. **Every proof reveals the identity.** A v2 proof carries `identityHash` and `keyId` (Agent-Protocol R7). Any app
   that verifies a signature learns who signed it. Two apps can join what they know through that same `identityHash`.

What the person wants:
- an app asks for a signature;
- the person chooses which account answers;
- the app gets a key that is stable for that app;
- that key reveals nothing about the person's identity or their other apps.

## 2. Three levels

Each level proves something different, so each signs with different material.

| Level | What it proves | Signs with | What the other side sees |
|---|---|---|---|
| **App** (sign in to an app, sign for an app) | "the same account as last time, for this app" | an **app key**, derived for the app's origin and the chosen account | one stable public key; no identityHash, no root, no other app's key |
| **Claim** (a name in a namespace: `suign.localhost`) | "this name belongs to this identity", publicly, so anyone can verify it | the **persona** the person chooses: a whole identity | the name ↔ that persona's identityHash and public keys |
| **Own authority** (the main server, the gateway's owner/admin, the person's own monad) | "the owner is acting" | the persona's **agent key** (Agent-Protocol R8), `audience` = that authority | the identity and the role it holds there; that is the point of this level |

All three come from the same 12 words. The seed never leaves the agent (Agent-Protocol §1; Identity-Access-Design:
the agent on `cleaker.me`).

## 3. Derivation

### Today

The identity seed is: BIP-39 seed from the 12 words (empty passphrase) → HKDF → 32 bytes. The code is in
`core/identity/recoveryPhrase.ts` (Identity-Access-Design §2).

### Personas

A persona is a whole identity: its own `#seed` for `new ME(...)`, so its own identityHash, proof keys and agent key.

```
persona 0 = today's identity seed (unchanged)
persona n = HKDF(bip39Seed, info = "me/persona:v1:" + n)    for n ≥ 1
```

- **Persona 0 must be exactly today's seed.** No existing identity, claim or registered key may change. Only n ≥ 1
  uses the new label.
- **Unlinkable without a statement.** Two personas cannot be shown to belong to one person unless the person signs a
  link statement with both. That statement is optional, and only on the person's request.

### App keys

An app key belongs to a persona and is used for one app only.

```
appKey(persona, audience, account) = Ed25519 from
  HKDF(personaSeed, info = "me/app-key:v1\n" + audience + "\n" + account)
```

- **`audience` is the app's origin as the browser reports it** (scheme, host, port), taken by the agent from the
  request it received, the same way the requesting origin is taken today (Agent-Protocol R5). **The app never supplies
  it.** Otherwise app A could ask for app B's key and act as B's user.
- **`account`** is a small integer the person chooses on the agent's screen: 0, 1, … "Two accounts in one app" means
  two values of `account`.
- **Hardened only:** every step is an HKDF from secret material. No extended public key exists, so one leaked app key
  reveals neither the others nor the persona.
- **Nothing new to back up.** Every key comes again from the 12 words. The agent keeps only a list of which apps and
  accounts were created, with labels the person chose. The list is a convenience, not a secret: losing it loses no key.
- **Rotation and revocation for one app:** add a version to the info (`me/app-key:v1\n…\nv2`). The other apps and the
  identity are untouched.

## 4. The flow (app level)

1. **The app asks for a capability with its limits, not a credential path.** For example:
   `{ op: "sign-in", challenge }` or `{ op: "sign", payloadHash, challenge }`.
2. **The agent shows:**
   - the exact requesting origin;
   - the action;
   - the persona and the account it would use, with the accounts already used for this app;
   - "new account".
3. **The person chooses.** The agent derives the app key, then signs:
   `{ v, op, audience, account-key public, challenge, payloadHash?, nonce, issuedAt, expiresAt }`.
   - It carries **no** `identityHash` and **no** `keyId` of the identity.
   - It uses its own tag, `me-app-proof/1\n`, so it can never be read as a v2 identity proof (the same rule as R7 for
     v1/v2).
4. **The app verifies** the signature under the public key, its own challenge, the expiry and the nonce. It then keys
   its account by that public key: "the same key as last time" is the same account.

Sign-in to an app is this flow with `op: "sign-in"`: proving control of the app key for a fresh challenge.

## 5. The other two levels, unchanged in kind

- **Claim.** Unchanged, but the agent asks which persona claims.
  - Persona 0 is the person's main identity.
  - A second name that should not be linked to the first is claimed by another persona.
  - The claim stays public by design: it binds the name to that persona's identityHash.
- **Own authority** (main server, gateway, the person's monad). Agent-Protocol as written:
  - the agent key of the persona that holds the role signs;
  - `audience` = that authority;
  - the proof is single-use and has an expiry.

  The agent's screen says plainly "acting as owner of <gateway>", so it is never confused with an app sign-in. The
  authority still authorizes on its own state (`daemon.gateways.<id>`: is this identity owner or admin), never from
  the proof alone.

## 6. Limits (stated, not solved here)

- **Cryptographic unlinkability is not anonymity.** IP address, timing, browser fingerprint, an email the person gives
  the app, or a payment can still link accounts. This design removes only the link that signatures would add.
- **The origin is the app's identity.** An app that moves to another origin sees new keys. Moving needs an explicit
  migration: the person signs "old key → new key" for that app.
- **Who keeps the list of apps and accounts.** Kept on the agent, it is a local index; synced, it is personal data.
  Same rules as Sync (Identity-Access-Design). **Open.**
- **Persona numbering is not a secret.** Anyone holding the 12 words can derive every persona: the words remain the
  single root of trust.
- **Servers that verify v2 today** (monad, netget) do not accept `me-app-proof/1`. They have no reason to: it is for
  apps, not for the person's own authorities. Mixing the two tags must be rejected on both sides (negative tests below).

## 7. Negative tests (to write before this can be called met)

| # | Attempt | Must be |
|---|---|---|
| P1 | App A gets a signature with the app key of B's origin by putting B in its request | impossible: the agent takes the audience from the browser-reported origin |
| P2 | Two apps compare the public keys they received for one person | different keys; no field links them |
| P3 | An `me-app-proof/1` is presented to a monad or gateway as an identity proof | refused (wrong tag) |
| P4 | A v2 identity proof is presented to an app expecting `me-app-proof/1` | refused (wrong tag) |
| P5 | Persona 0 derived after this change | byte-identical to today's identity seed, for a fixed test phrase |
| P6 | Account 0 and account 1 for one app | different keys; each stable across derivations |
| P7 | A leaked app key | does not reveal any other app key, the persona seed or the identityHash |
| P8 | The same app proof replayed | refused (nonce, expiry, the app's own challenge) |

## 8. Decisions to take

1. The exact HKDF labels and encodings (above: a proposal).
2. Where the app/account list lives, and whether it syncs.
3. Whether a persona other than 0 can hold an agent key on the same agent, and how the screen shows which is active.
4. The app-side verifier: a small library apps can use, so that every app does not write its own.
5. Order of work relative to Agent-Protocol's first cut (§10) and the closing of the old path (§8).

## 9. Accounts declared on a surface (proposal, 2026-12-18)

### What it is

A person can **declare** an account on a surface: for example a wallet inside FullTrailer, holding keys the person
chooses to put there. It is an account the person has on that surface. It is **not** their `/.wallet`.

| | `/.wallet` (the person's) | a wallet declared on FullTrailer |
|---|---|---|
| Where it lives | the person's namespace, on its own origin | on FullTrailer's surface, because the person declared it there |
| Who can read it | only the person, in their namespace's tab | FullTrailer, because the person gave it to it |
| What signs for it | the identity's keys | FullTrailer's app key (§3, `audience` = FullTrailer's origin) |
| What it holds | whatever the person keeps there | only what the person chose to put into it |
| If it leaks | — | that account only: not `/.wallet`, not the persona, not other apps (P7) |

### The rule it follows

1. **Nothing private comes down to a surface on its own.** `/.wallet`, `/keychain`, `/.me` and the rest of the
   identity's own pages open in the namespace's tab (its own origin), never inside a surface's page: anything drawn in
   a page is readable by that page's scripts. The origin is the only real boundary in a browser.
2. **What exists on a surface, the person made there, explicitly.** Showing (cleaking) a chosen value, a tag on a place
   (`namespace @ url` + `#love`), declaring a wallet in FullTrailer: each is one act of the person, signed with that
   surface's key.
3. **Moving something from `/.wallet` into a surface's account is a transfer the person signs in their own tab.** The
   surface never reads `/.wallet` to get it.

### Where it is written (sketch)

```
<persona>.surfaces["<surface origin>"].wallet      the account, a branch of the person's own tree
```

Encrypted and signed with that surface's app key, so this branch is the only part of the tree that surface can read.

### Open

- **Where the working copy lives:** on the person's monad (the surface reads it with a grant), or on the surface's own
  monad (the person keeps the key). The first keeps the data home; the second lets the surface work while the person's
  monad is off.
- **Several accounts on one surface:** one per app account (`account` in §3), so two wallets on one app stay unlinked
  unless the person links them.
- **Sign-in from a site:** the secret is never typed into a surface's page; the person signs in in the namespace's tab
  and the surface receives only what was cleaked, signed. Design note to write before building it.

### Negative tests (to add to §7)

| # | Attempt | Must be |
|---|---|---|
| S1 | A surface's page asks for `/.wallet`, `/keychain` or `/.me` | opens the namespace's own origin in another tab; nothing of it is drawn in the surface's page |
| S2 | A surface reads the account another surface declared | impossible: different app keys, no shared branch |
| S3 | A leaked surface account key | does not reveal `/.wallet` or any other surface's account |
| S4 | A transfer from `/.wallet` to a surface account started by the surface | refused unless the person signs it in their own tab |
