# APM Seed: notes for agents

A browser app that fills an APM environment in Unify with a realistic sample portfolio, after checking what the environment holds and asking (see README.md for what users see). Built like Rewind: same connection screen, env.js lookup and app-client sign-in.

## What talks to the SDK

- `src/sdk.ts` builds the config from a connection, signs in (Cognito authorization code flow, back to `callbackUrl()`: the page address under Vite's `base`) and reads who is signed in. A developer's `.env` becomes a built-in connection. It also lists the environment's people through `searchUsers` (raw GraphQL with the SDK's token; the SDK has no user lookup, and `searchUsers` works for every role).
- `src/seed.ts` holds **every** knowledge-graph call: counts and name lookups for the inventory, the attribute model, the sample objects with their current values in given categories (`objectsNamed`, for the owner update), three writes (`createObjects`, `updateObjects` for attribute values, `createRelations`) and one delete (`deleteObjects`, for deleting an earlier sample first). It is the only `dataAccess` file in `app.json`. `definitions()` reads the `core`, `user` and `apm` category types (`CATEGORY_TYPES`): APM's three categories are typed `APM` since backend changeset zz-106 (NGH-10814), and the SDK leaves that type out unless asked, so without it every APM attribute stays empty. SDK 8.2.2 doesn't list `apm` yet, hence the one cast; from 9.1.11 it's a known type. Seeding never updates, hides or deletes anything it didn't create in the same run, except two confirmed choices: deleting the earlier sample first, and the owner update (below). `objectsNamed` with no category ids returns ids and names only.
- `src/connection.ts` (pure, tested) and `src/envjs.ts` are Rewind's: connections in `localStorage`, env.js read in a sandboxed iframe. The lookup also reads `unifyManagementUrl` when env.js has it; `appClientsUrl()` turns it into the link to Unify Management › App clients on the connect and help pages. Without it, the text stays plain: don't guess Management's host.
- `src/demo.ts` implements the same `Target` interface (`src/types.ts`) in memory, for `?demo` (an environment with data) and `?demo=empty`.

## Pure logic (unit-tested)

- `src/plan.ts`: everything a run writes, worked out before the first write, with ids made up front so relations need no lookups. A full run must stay at or under `MAX_WRITES` (5,000, app.json's writes per click); `plan.test.ts` checks it. Links come from the dataset itself: each application lists its technologies, and each application and technology its capabilities.
- `src/values.ts`: attribute values by type and name, from the environment's own attribute model. Built-in categories are filled too: `readOnly` on a category definition means the definition can't be changed, not its values, so the app doesn't read it (skipping them once left every real APM tenant without values while the demo looked fine).
- `src/review.ts`: what the review dialog says (what's there, names that exist already, what's added, which attributes get source values and which made-up ones), and `apmMissing()`: whether APM's own categories (`APM_CATEGORIES`, by id or name, as the APM backend migrations match them) exist. Tenants without APM enabled have only Unify's Core attributes, so most source facts can't land; the review warns.
- `src/run.ts`: writes a plan in calls of 100 deletes, 20 objects or 50 relations: `plan.deletes` first (when the person chose to delete the earlier sample), and only after all of them objects, then attributes, then relations. Stops at the first failure and reports how many changes landed, so a failed delete adds nothing.
- `src/clear.ts`: the earlier sample (every object with one of the sample's names, copies included) and `MAX_DELETES` (2,000, app.json's deletes per click).
- `src/profile.ts`: one consistent profile per object (fits in the TIME quadrant, the eight AI ratings, % AI relevance and readiness with APM's own formulas and gates from libs/apm `computeAiRelevance` / `computeAiReplaceabilityIndex` / `aiReplaceabilityDisplayScore`, AI availability, transformation pattern and risk), and `profileValue()` mapping it onto APM's attribute names. `categoryValues()` in values.ts tries source facts, then the profile, then the generator, and gives unknown text attributes a fallback, so every non-reference attribute gets a value (tested against the demo's copy of APM's attribute model).
- `src/people.ts`: owners from the environment's people.
- `src/owners.ts`: the owner update. Owner fields are string/text attributes matching `isPersonAttr`; every one on an object with a sample name gets the next person in a shuffled round. The other values in each written category are sent back as read, because the SDK doesn't document whether `updateObjects` merges or replaces a category's values.

## The check before writing

`src/main.ts` → `check()` reads the inventory, the attribute model and (optionally) the people, builds the plan, and opens a modal `<dialog>`. Nothing is written until **Add the sample** is pressed in it; when the environment holds any data, that button stays disabled until the person ticks that they know the sample is added alongside. Keep both: the gates' explore journey goes through them.

The check also reads the earlier sample (`clear.ts`). When there is one, the review offers **Delete the earlier sample first** (not offered above `MAX_DELETES`). Ticking it rewrites the intro, the confirmation text and the button, hides the names-that-appear-twice warning, and unticks the confirmation so it has to be given again for the delete. Keep deletes limited to objects with the sample's names, and keep the README and help (`#help-start-over`) in step.

**Update owners** (`checkOwners()` → `openOwnerReview()`) is separate: it reads people, owner attributes and the sample's objects, and its dialog always needs the tick (it changes existing data) before **Update owners**. Keep it limited to objects with the sample's names and to their owner fields, and at most `MAX_OWNER_WRITES` objects. The README and the help page (`#help-owners`) say what it does and needs; update them with it.

## Data

`src/data/dataset.json` is generated by `scripts/build-dataset.py` from an Alfabet export (see README, *The sample data*); change the script, not the JSON. Each object carries `facts` from the export, which `valueFromFacts()` in `src/values.ts` matches to the environment's attributes before anything is made up.

`src/data/dataset.json` (439 applications, 322 technologies) and `src/data/captree.json` (10 domains, 57 capabilities). Names must stay unique per type, and every link must point at something in the sample (tested).

## Run

`npm run dev` (port 4208; `PORT=<port> npm run dev` for a port your app client allows as a redirect URL), `npm test`, `npm run typecheck`. Try `http://localhost:4208/?demo`. Gates: `node ../sdk-app-gates/bin/sdk-gates.js .`.

Don't seed a shared environment to try a change: use `?demo`, or a sandbox environment you own.

Publishing: `.github/workflows/pages.yml` (GitHub Pages; `BASE_PATH` sets Vite's `base`). See README, *Publishing on GitHub Pages*.
