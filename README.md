# APM Seed

Fill an APM environment in Unify with a realistic sample portfolio, so you can demo or test APM without entering data by hand. It runs in the browser, signs you in to your own Unify, and writes as you.

## What it adds

- **110 applications and 24 technologies**, with names and descriptions of a mid-size company's estate.
- **Attribute values** on each, generated for the attributes the environment actually defines (it reads the environment's own attribute model, so it never drifts): lifecycle, criticality, cost, users, renewal and end-of-life dates, vendor, version and so on. Built-in categories are filled too: only their definitions are read-only, not their values. If none of the attributes are ones it knows how to fill, the review says so.
- **Owners and responsible people**, from a sample name pool or from the people who have an account in the environment.
- **A capability model**: 10 domains and 57 capabilities, with the parent/child hierarchy (`isParentOf`).
- **Links**: application and technology → capability (`enables`), application → technology (`dependsOn`, 2–5 per application).

Pick any combination, and how many applications and technologies. Links are only made between objects created in the same run.

## It checks before it writes

Pressing **Check environment** reads, without writing:

- how many applications, technologies, capabilities, elements of every type and relations the environment holds;
- which of the sample's names exist there already (a sign the sample was added before, or of an imported model with the same capability names);
- the attribute model, and the people if you chose them as owners.

It then shows a review: what's there now, the names that will appear twice, and exactly what will be added (a full run is about 940 changes). Nothing is written until you press **Add the sample**. When the environment contains any data at all, the review says so in red and the button stays disabled until you tick that you understand the sample is added alongside it.

Adding the sample only ever creates new objects and relations, and sets attributes on objects it created in the same run. It never changes, hides or deletes anything that was there, unless you choose to delete an earlier sample first (below). Without that, running twice adds the sample twice.

## Starting over: delete the earlier sample first

When the sample was added before (a run that stopped halfway, or an older version), the review offers **Delete the earlier sample first**, so the run replaces it instead of adding a second copy.

**What it does**

1. At **Check environment**, also reads every application, technology and capability whose name is one of the sample's (all of the sample's names, whatever this run adds), copies included.
2. In the review, offers the option with the count per type. Ticking it changes the review: the intro says what is deleted, the names-that-appear-twice warning goes away, the confirmation reads *I understand N objects are deleted permanently before the sample is added*, and must be ticked again, and the button becomes **Delete N objects and add the sample**.
3. Deletes those objects first, 100 per call. Deleting an object also deletes its relations, attribute values and its places in views. Only once every delete has finished does it create the new sample; if deleting fails, nothing new is added and checking again picks up what's left.
4. Leaves everything else alone: objects with other names, other element types, and the views themselves.

**What it needs**

- **Objects with the sample's names.** Recognition is by name only, so an object someone made with one of those names (e.g. *Human Resources*) is deleted too. The review shows the counts; check them before ticking.
- **At most 500 of them** (the certified tier's deletes per click). Above that the option isn't offered; remove some in Unify and check again.
- **An account allowed to delete in the model**, as well as create in it.

Deleting can't be undone.

## Updating owners later

A new environment usually has few people with an account, so the sample is often added with sample names as owners. Once colleagues have joined, **Update owners** (a separate panel under the choices) makes them the owners instead. It's the one action that changes existing objects, so it has its own check and review.

**What it does**

1. Reads the people who have an account in the environment (service and import accounts left out), the owner attributes of applications, technologies and capabilities, and every object with one of the sample's names.
2. Gives every owner field on those objects one of those people, shared out evenly in a shuffled round, so everyone owns about as much. Every owner field gets a new value, including owners someone set by hand.
3. Leaves everything else alone: the other values in the categories it writes are read first and sent back unchanged, and objects without a sample name aren't touched.
4. Shows a review first (how many objects and owner fields, who becomes owner) and writes only after you tick that the current owners are replaced and press **Update owners**. One write per object.

Run it again whenever more people join; each run shares the owners out afresh.

**What it needs**

- **The sample, added before.** Objects are recognised by name: renamed ones are skipped, and every copy is updated if the sample was added more than once (up to 1,000 objects per run).
- **People with an account in the environment**, invited by an admin in Unify Management. Listing them works for every role (`searchUsers`), so no admin rights are needed.
- **Owner attributes**: string or text attributes whose name contains *owner*, *responsible*, *contact*, *steward*, *person* or *verified by*, in any category, built-in ones included. The APM attribute set has them.
- **An account allowed to edit the model.**

Owners are stored as names in text attributes, as when the sample is added; they aren't linked to the user accounts.

## Connecting

The same as Rewind. An admin adds APM Seed once: an **Authorization code** app client in Unify Management › App clients, with the published address as redirect and sign-out URL, whose client ID they share (or the address under Configuration › MCP Server Callbacks, and no client ID: then APM Seed signs in through Unify's own client, which the env.js lookup finds). Everyone else types their Unify address, pastes the client ID if there is one, and signs in. The in-app help page (`#help`) has the steps and shows the exact redirect URL. When the environment's env.js says where Unify Management is (`unifyManagementUrl`), the connect page and the help page link straight to its App clients page.

The account you sign in with must be allowed to create elements and relations, and to delete elements if you delete an earlier sample first.

## Try it without signing in

`?demo` runs the whole flow against a pretend environment that already holds data (including a few sample objects, to try **Update owners**); `?demo=empty` against an empty one. Nothing is written anywhere.

## Publishing on GitHub Pages

`.github/workflows/pages.yml` tests, builds and publishes on every push to `main`:

1. Settings › Pages › Source: **GitHub Actions**.
2. Give the repository read access to `@bizzdesign/sdk-bundle` (package settings › Manage Actions access); the workflow installs it with its own token.
3. The site is served at `https://<org>.github.io/<repo>/`. For a custom domain, set it in Settings › Pages and set the repository variable `APM_SEED_BASE_PATH` to `/`.
4. That address is what every admin registers as the redirect URL. It must match exactly, trailing slash included.

The site holds no secrets and loads nothing from third parties (Inter is bundled).

## Quality gates

`app.json` asks for the **certified** tier with `read`, `write` and `delete`: a full run is up to 1,000 writes in one confirmed click, above the shared tier's 500; an owner update is one write per sample object (at most 1,000); and deleting an earlier sample first is up to 500 deletes in that same confirmed click, 100 per call. All reads and writes are in `src/seed.ts`. Run the gates with `node ../sdk-app-gates/bin/sdk-gates.js .`.

## Run it

```bash
cp .env.example .env   # optional: a built-in connection for development
npm install
npm run dev            # http://localhost:4208
npm test
```

To sign in during development, run on a port your app client lists, e.g. `PORT=4200 npm run dev` with `http://localhost:4200` as a redirect URL.
