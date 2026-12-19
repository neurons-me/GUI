# Site ∩ Namespace — what the QR unfolds on someone else's site

Status: proposed 2026-12-19, first cut implemented in `this.gui` (see "Implemented").

## The rule

On a site with a branding (netget, FullTrailer, neurons.me, any WebApp), the window holds **two trees**:

| Tree | Mark | Holds | Writes |
|---|---|---|---|
| The site's | its brand | the site's own places (`127.0.0.1:7410 / gateway.owners`) | the page's URL (path + fragment) |
| Yours | the QR.me | **the intersection** of you and this site — never your whole namespace | your own `.gui` state, never the site's URL |

The trees never overlap and never merge. What passes between them is drawn as a **line**: the site asks, you answer.

## What the QR unfolds on a site (the intersection)

| Entry | What it shows |
|---|---|
| **You here** | how this site sees you: the namespace you are signed in as and the site you are on. A site may add your standing on it (owner / admin / reader / not recognized). |
| **Asks** | what this site asked you for (`profile.name`, …), each with its reason; pending ones carry Allow / Deny. |
| **Given** | what you allowed this site in this visit; each one can be taken back. |
| **My namespace** | the way out to your own place: Keys, Wallet, Profile, Contacts and signing in with your secret live there. |

What is **not** on a site: your Keys, your Wallet, your Profile/Contacts editors, your Chains, your secret. Everything a
page draws, its JavaScript can read; your home is drawn only by your namespace's own code, at its own origin.

## Asking: "the site asks for profile.name — do you allow it?"

1. The site's code asks through `useAskMe()`: `ask('profile.name', 'to show your name beside your standing')`.
2. The ask appears under **Asks**, and a line joins the site's mark to your Asks icon while it waits.
3. You choose **Allow** or **Deny**. Allow reads that one path from your namespace (`readConfirmed`) and hands the site
   that value only; it is listed under **Given**, where you can take it back.
4. The site gets `{ granted, value }` — never anything else, never a key.

**Never askable** (refused before it is shown): secret scopes (`_` / `~` segments), `keys`, `wallet`, and any path
naming a secret, seed, password, passphrase or private key. A site that needs your key's work asks for a **signature**
(future: the agent signs at your end; the site receives the signature, never the key).

The other direction (from here into your namespace — saving something a site shows you) is the same line drawn the
other way: the site offers, you accept, your namespace writes it with your own signature. Not built yet.

## Where signing in happens

Signing in with your secret belongs to your namespace's own origin (cleaker / the agent: small, trusted code). A site
receives a session, never the secret. Today the dev-env serves netget and the namespace `localhost` from the **same
origin** (`127.0.0.1:7410`), so the sign-in form still appears on the site's page there; in the real setup the
namespace has its own origin and a site's page cannot reach it. Moving sign-in off sites is a later step.

## Placement (both marks on screen)

Each mark owns its edge and grows from its corner toward the centre:

- opposite sides: each its own column, full height;
- same side: the brand the half near it, the QR the other half; a tree that runs out of room folds into ▾ rather than
  entering the other's half;
- addresses on each mark's edge; 🔍 ⚙ beside the brand when it is in a bar, else beside the QR;
- each tree's panes open beside its own icons; lines never cross the other tree's icons.

## Implemented (first cut, dev-env only)

- `src/react/session/siteIntersection.ts` — entries, the ask/allow/deny/take-back reducer, the never-askable paths
  (`tests/siteIntersection.test.ts`).
- `src/react/session/SiteIntersectionPanes.tsx` — the panes beside the QR (state in memory, never in the URL),
  `useAskMe()` / `useGiven()` for the site's code (exported from `this.gui`), the dashed line from the site's brand to
  your Asks while an ask waits.
- `Namespace.tsx` — signed in on a site with a branding, the QR's rail shows the intersection entries only. With room
  (window ≥ 1100px) the site's tree keeps to the other half while your panes are open; narrower, the site's tree folds
  while they are open and comes back as it was when they close.
- netget's Gateway → Owner & admins → "you" asks for `profile.name` ("ask for my name") as the first real ask.

- "Do you allow it? Which one?": an ask is answered with **Share** or **Deny**, and Share carries the value the
  person chose — what their namespace holds at that path (only when it was read) or another value they type (an alias).
  A failed, closed or missing read is said as such and is never a grant; a grant without a value is refused.
- Signing out or another namespace signing in clears everything of the last one (pending asks are answered "refused",
  Given is emptied), even while the page stays mounted.

Verified on the dev-env (127.0.0.1:7410, test identity): ask → line → choose a value → Share → Given → sign out and back in leaves nothing → the site shows what you gave,
the URL unchanged throughout.

Not built: Offer (the site offering a value for your namespace) and Sign (a signature from your agent, keys never leave it), standing per site from the site's own document, persisting what was given (per site, in `.gui`), the
reverse direction, signatures, moving sign-in off sites, the general placement function, a test for the shell wiring.
