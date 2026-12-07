# APM Seed

Fill an APM environment in Unify with a realistic sample portfolio, so you can demo or test APM without entering data by hand. It runs in the browser, signs you in to your own Unify, and writes as you.

## What it adds

- **439 applications and 322 technologies** from a bank's estate (trading, treasury, lending, payments, HR and payroll per country, SAP), with the 1,845 links saying which technologies each application runs on. Where a name occurs more than once, its version is part of the name, since Unify names are unique per type.
- **Attribute values** on each, for the attributes the environment actually defines. What the source data knows is used as it is: lifecycle (Planned/Active/Retiring), TIME (Invest/Tolerate/Migrate/Eliminate), deployment, technology status (Adopt/Trial/Assess/Hold/Sunset) and category, verification status, start and end-of-life dates, version, vendor and strategic. Fits, TIME and the AI attributes are worked out per application so they agree with each other (below). Every other attribute gets a made-up value (it reads the environment's own attribute model, so it never drifts): lifecycle, criticality, cost, users, renewal and end-of-life dates, vendor, version and so on. Built-in categories are filled too: only their definitions are read-only, not their values. If none of the attributes are ones it knows how to fill, the review says so.
- **Owners and responsible people**, from a sample name pool or from the people who have an account in the environment.
- **A capability model**: 10 domains and 57 capabilities, with the parent/child hierarchy (`isParentOf`). Every application and technology enables one to three of them (918 links), mapped by name.
- **Links**: application and technology → capability (`enables`), application → technology (`dependsOn`).

Pick any combination, and how many applications and technologies. Links are only made between objects created in the same run.

## Every attribute gets a value

Every attribute the environment defines on applications, technologies and capabilities gets a value, except references (Ownership, Owner Organization), which would need objects to point at. In this order:

1. **The source data**, where it has a value: an enum only takes it for the meaning its name points to (*Lifecycle State* → lifecycle), so a lifecycle's *Planned* never lands in *AI Availability*.
2. **A profile per application** (`src/profile.ts`), so the attributes agree the way APM reads them:
   - *Technical Fit* and *Business Fit* (0–10) land in the quadrant of the TIME recommendation (APM: both ≥ 5 is Invest, only Business Fit Migrate, only Technical Fit Tolerate, neither Eliminate). Without a TIME recommendation in the source, it follows from lifecycle and strategy.
   - **% AI relevance** from *AI Task Suitability*, *AI Business Value Potential* and *AI Opportunity Scale* (40/30/30%, Very Low = 1 … Very High = 5, converted to 0–100%), capped at 50% when any is Low or Very Low.
   - **% AI readiness** from *AI Solution Suitability*, *Data Readiness*, *Technology Transition Complexity*, *Risk, Security and Contractual Constraints* and *Organisational Adoption Readiness* (25/20/20/20/15%, Very low = 1 … Very high = 5, 0–100), forced to at most 24 by a Very low on solution suitability, data readiness or constraints, and capped at 65 by any Low or Very low. Rounded and capped exactly as APM computes and stores it.
   - The ratings come from what the application does (its capabilities: case management and BI are very AI-shaped, payroll and integration hardly), how it's deployed and sourced (SaaS and COTS: fewer barriers; bespoke, mainframe and on-premise: more), whether it's strategic, its lifecycle, and how regulated its work is (payroll, HR, lending, identity).
   - *AI Availability*: Embedded for configured SaaS products with AI already in them, Planned for bespoke systems or where barriers are high, otherwise Available. *AI Transformation Pattern*: Retain when AI hardly helps (relevance under 40%) or the application is on its way out, Replace when it's being moved on (TIME Migrate or Eliminate) and readiness allows, Rebuild for in-house systems that would gain a lot, otherwise Reinforce. *AI Risk*: High for work deciding about people or money (EU AI Act), Limited for customer-facing assistants, otherwise Minimal.
   - Strategic Alignment and Cost Efficiency Scores (0–10) follow the source's *strategic* flag and the fits.
3. **Made up** from the attribute's name and type, for the rest (cost, users, contract and support dates, …), and a readable text for text attributes nothing knows.

The review lists, per type, which attributes come from each.

## It checks before it writes

Pressing **Check environment** reads, without writing:

- how many applications, technologies, capabilities, elements of every type and relations the environment holds;
- which of the sample's names exist there already (a sign the sample was added before, or of an imported model with the same capability names);
- the attribute model, and the people if you chose them as owners.

It then shows a review: what's there now, the names that will appear twice, which attributes get values from the source data and which get made-up ones, and exactly what will be added (a full run is about 4,400 changes). When applications or technologies have no APM attributes (the tenant's *APM Application Properties* / *APM Technology Properties* categories, which the backend creates only for tenants with APM enabled), the review warns that lifecycle, rationalization, dates and the like have nowhere to go. Nothing is written until you press **Add the sample**. When the environment contains any data at all, the review says so in red and the button stays disabled until you tick that you understand the sample is added alongside it.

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
- **At most 2,000 of them** (two copies of the sample; app.json's deletes per click). Above that the option isn't offered; remove some in Unify and check again.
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

- **The sample, added before.** Objects are recognised by name: renamed ones are skipped, and every copy is updated if the sample was added more than once (up to 2,000 objects per run).
- **People with an account in the environment**, invited by an admin in Unify Management. Listing them works for every role (`searchUsers`), so no admin rights are needed.
- **Owner attributes**: string or text attributes whose name contains *owner*, *responsible*, *contact*, *steward*, *person* or *verified by*, in any category, built-in ones included. The APM attribute set has them.
- **An account allowed to edit the model.**

Owners are stored as names in text attributes, as when the sample is added; they aren't linked to the user accounts.

## The sample data

`src/data/dataset.json` is built from an Alfabet export (applications, technologies, application→technology relations, three `.xlsx` files) by `scripts/build-dataset.py`:

```bash
python3 -m venv .venv && .venv/bin/pip install openpyxl
.venv/bin/python scripts/build-dataset.py APPLICATION.xlsx Technologies.xlsx "App Tech rel.xlsx"
```

It keeps only technologies some application uses, drops trashed rows and test entries, adds the version to names that occur more than once, maps every application and technology to capabilities in `src/data/captree.json` (name rules, plus a table of guesses for system codes that say nothing), and records what the export knows as *facts*. `src/values.ts` matches facts to the environment's attributes: enums by value name, dates, text and yes/no by attribute name.

## Connecting

The same as Rewind. An admin adds APM Seed once: an **Authorization code** app client in Unify Management › App clients, with the published address as its callback URL (no logout URL needed), whose client ID they share. Everyone else types their Unify address, pastes the client ID and signs in. The in-app help page (`#help`) has the steps and shows the exact callback URL. When the environment's env.js says where Unify Management is (`unifyManagementUrl`), the connect page and the help page link straight to its App clients page.

The account you sign in with must be allowed to create elements and relations, and to delete elements if you delete an earlier sample first.

## Try it without signing in

`?demo` runs the whole flow against a pretend environment that already holds data (including a few sample objects, to try **Update owners**); `?demo=empty` against an empty one; `?demo=noapm` against an empty one without APM's attributes (only Unify's built-in Core attributes), to see that warning. The demo's attribute model is APM's own: the ids, names and values the backend migration creates. Nothing is written anywhere.

## Publishing on GitHub Pages

`.github/workflows/pages.yml` tests, builds and publishes on every push to `main`:

1. Settings › Pages › Source: **GitHub Actions**.
2. Give the repository read access to `@bizzdesign/sdk-bundle` (package settings › Manage Actions access); the workflow installs it with its own token.
3. The site is served at `https://<org>.github.io/<repo>/`. For a custom domain, set it in Settings › Pages and set the repository variable `APM_SEED_BASE_PATH` to `/`.
4. That address is what every admin registers as the callback URL. It must match exactly, trailing slash included.

The site holds no secrets and loads nothing from third parties (Inter is bundled).

## Quality gates

`app.json` asks for the **certified** tier with `read`, `write` and `delete`, and limits above it: a full run is about 4,400 writes in one confirmed click (limit 5,000; the certified tier allows 1,000), an owner update is one write per sample object (at most 2,000), and deleting an earlier sample first is up to 2,000 deletes in that same confirmed click, 100 per call. The manifest gate fails until the gates policy allows these limits. All reads and writes are in `src/seed.ts`. Run the gates with `node ../sdk-app-gates/bin/sdk-gates.js .`.

## Run it

```bash
cp .env.example .env   # optional: a built-in connection for development
npm install
npm run dev            # http://localhost:4208
npm test
```

To sign in during development, run on a port your app client lists, e.g. `PORT=4200 npm run dev` with `http://localhost:4200` as a callback URL.
