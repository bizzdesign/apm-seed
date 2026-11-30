// Inter, bundled with the site (no Google Fonts request from a customer-facing page).
import '@fontsource-variable/inter';
import { logoSvg } from './brand';
import { lookedUpManagementUrl, renderConnect } from './connect';
import { type Connection, activeId, savedConnections, setActive } from './connection';
import { type EarlierSample, MAX_DELETES, describeEarlier, earlierSample } from './clear';
import { demoTarget } from './demo';
import { renderHelp } from './help';
import { MAX_OWNER_WRITES, type OwnerPlan, ownerFields, ownerReview, planOwners, sampleNames } from './owners';
import { optionsHtml, readOptions, saveOptions, savedOptions, syncOptions } from './options';
import { type Plan, buildPlan, noValuesFilled, plannedNames } from './plan';
import { apmMissing, n, review } from './review';
import { SeedError, runPlan } from './run';
import { builtInConnection, callbackUrl, connect, esc, signOutHere } from './sdk';
import { tenantTarget } from './seed';
import { type CategoryDef, type Options, SEED_TYPES, type SeedType, type Target } from './types';
import { SAMPLE_PEOPLE, mulberry32 } from './values';

const app = document.querySelector<HTMLElement>('#app')!;
const params = new URLSearchParams(location.search);
const demo = params.has('demo');

/** Back to this page with no hash, keeping `?demo`. */
const home = (hash = '') => `${location.pathname}${demo ? location.search : ''}${hash}`;

function activeConnection(): Connection | undefined {
  const builtIn = builtInConnection();
  const all = [...(builtIn ? [builtIn] : []), ...savedConnections()];
  return all.find((c) => c.id === activeId()) ?? (builtIn && !savedConnections().length ? builtIn : undefined);
}

let connection: Connection | undefined;
let target: Target | undefined;
let me: string | undefined;

const header = () => `
  <header class="top">
    <span class="brand"><span class="unify-logo" role="img" aria-label="Unify">${logoSvg()}</span><span class="brand-sep" aria-hidden="true"></span>APM Seed</span>
    <nav class="links">
      ${
        target?.demo
          ? `<span class="muted">${esc(target.label)} <span class="chip">nothing is written</span></span><a href="?demo${params.get('demo') === 'empty' ? '' : '=empty'}">${params.get('demo') === 'empty' ? 'Demo with data' : 'Empty demo'}</a><a href="${esc(location.pathname)}#connect">Connect your Unify</a>`
          : target
            ? `<span class="muted">${me ? `${esc(me)} · ` : ''}<strong>${esc(target.label)}</strong></span><a href="#connect">Switch</a><button class="link" data-signout>Sign out</button>`
            : ''
      }
      <a href="#help">Help</a>
    </nav>
  </header>`;

function showConnect(notice?: string): void {
  renderConnect(app, {
    builtIn: builtInConnection(),
    notice,
    use: (c) => {
      setActive(c.id);
      // A fresh page: the SDK is set up once per page, for one connection.
      location.assign(location.pathname);
    },
  });
}

function route(): boolean {
  // #help, or #help-<section> to open it at that section (e.g. #help-owners).
  if (location.hash === '#help' || location.hash.startsWith('#help-')) {
    renderHelp(app, { redirect: callbackUrl(), back: target ? '#' : '#connect', backLabel: target ? 'Back to APM Seed' : 'Connect', section: location.hash.slice('#help-'.length) || undefined, managementUrl: connection?.managementUrl ?? lookedUpManagementUrl() });
    return true;
  }
  if (location.hash === '#connect' && !demo) {
    showConnect();
    return true;
  }
  return false;
}

window.addEventListener('hashchange', () => {
  if (route()) return;
  if (location.hash === '#connect') location.assign(`${location.pathname}#connect`);
  else if (target) setup();
  else void start();
});

async function start(): Promise<void> {
  if (demo) {
    const mode = params.get('demo');
    target = demoTarget(mode === 'empty' || mode === 'noapm' ? mode : 'data');
    if (!route()) setup();
    return;
  }
  if (route()) return;
  connection = activeConnection();
  if (!connection) return showConnect();
  app.innerHTML = `<section class="center"><div class="spinner"></div><p class="muted">Signing in to ${esc(connection.name)}…</p></section>`;
  try {
    const session = await connect(connection);
    me = session.me;
    target = tenantTarget(session, connection.name);
  } catch (error) {
    app.innerHTML = `
      <section class="center">
        <h1>Could not sign in to ${esc(connection.name)}</h1>
        <p class="muted">${esc(message(error))}</p>
        <p class="muted">Check the connection, or see <a href="#help">If it doesn’t work</a>.</p>
        <div class="row"><button class="primary" data-retry>Try again</button><a class="button" href="#connect">Switch connection</a></div>
      </section>`;
    app.querySelector('[data-retry]')!.addEventListener('click', () => location.assign(home()));
    return;
  }
  setup();
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ── Setup: choose what to add ──

function setup(): void {
  const o = savedOptions();
  app.innerHTML = `
    <section class="page">
      ${header()}
      <div class="page-head">
        <p class="eyebrow">${esc(target!.label)}</p>
        <h1>Add a sample APM portfolio</h1>
        <p class="lead">Choose what to add. APM Seed first checks what’s in the environment already and shows you exactly what it will add; nothing is written until you confirm.</p>
      </div>
      <form class="panel setup" novalidate>
        ${optionsHtml(o)}
        <p class="problems bad" role="alert"></p>
        <div class="row"><button class="primary big" type="submit">Check environment</button></div>
      </form>
      <section class="panel owners" aria-labelledby="owners-title">
        <h2 id="owners-title">Update owners</h2>
        <p>Added the sample before your colleagues had accounts here? This gives every owner field on the sample’s applications, technologies and capabilities one of the people who have an account now, shared out evenly. Run it again whenever more people join.</p>
        <p class="hint">Needs people with an account in this environment (invited in Unify Management) and owner attributes: text attributes with <em>owner</em>, <em>responsible</em>, <em>contact</em> or <em>steward</em> in their name. Only objects with the sample’s names are changed, and only their owner fields. <a href="#help-owners">More about updating owners</a></p>
        <p class="problems bad" role="alert" data-owner-problems></p>
        <div class="row"><button data-owners>Check owners</button></div>
      </section>
    </section>`;
  wireHeader();
  const form = app.querySelector<HTMLFormElement>('form.setup')!;
  syncOptions(form);
  form.addEventListener('change', () => {
    syncOptions(form);
    saveOptions(readOptions(form));
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const options = readOptions(form);
    saveOptions(options);
    void check(options, form);
  });
  app.querySelector<HTMLButtonElement>('[data-owners]')!.addEventListener('click', (e) => void checkOwners(e.currentTarget as HTMLButtonElement));
}

function wireHeader(): void {
  app.querySelector<HTMLButtonElement>('[data-signout]')?.addEventListener('click', () => {
    if (connection) signOutHere(connection.clientId);
    setActive(null);
    location.assign(`${location.pathname}#connect`);
  });
}

// ── Check, then review ──

async function check(options: Options, form: HTMLFormElement): Promise<void> {
  const t = target!;
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const problems = form.querySelector<HTMLElement>('.problems')!;
  problems.textContent = '';
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const values = options.attributes || options.owners;
    const fill = options.portfolio && values;
    // Applications, technologies and capabilities all get values, so read all three attribute models.
    const readDefs = values && (options.portfolio || options.capabilities);
    const all = sampleNames();
    const [inventory, defs, people, earlier] = await Promise.all([
      t.inventory(plannedNames(options)),
      readDefs ? Promise.all(SEED_TYPES.map((type) => t.definitions(type))) : Promise.resolve([[], [], []] as CategoryDef[][]),
      options.owners && options.realPeople && fill ? t.people().catch(() => [] as string[]) : Promise.resolve(undefined),
      // Every object with one of the sample's names, whatever this run adds: what “delete the earlier sample” removes.
      Promise.all(SEED_TYPES.map((type) => t.objectsNamed(type, all[type], []))).then((found) => earlierSample(found.flat())),
    ]);
    const realPeople = people && people.length ? people : undefined;
    const plan = buildPlan({
      options,
      defs: { 'BDCore.Application': defs[0], 'BDCore.SoftwareTechnology': defs[1], 'BDCore.Capability': defs[2] },
      people: realPeople ?? SAMPLE_PEOPLE,
      rng: mulberry32((Math.random() * 2 ** 32) >>> 0),
      uuid: () => crypto.randomUUID(),
      today: new Date(),
    });
    if (!plan.writes) {
      problems.textContent = 'Nothing to add with these choices. Tick at least one.';
      return;
    }
    const owners = !options.owners
      ? undefined
      : realPeople
        ? `from the ${n(realPeople.length)} ${realPeople.length === 1 ? 'person' : 'people'} in this environment`
        : options.realPeople
          ? 'from sample names (this environment’s people couldn’t be read)'
          : 'from sample names';
    const missing = fill ? apmMissing({ 'BDCore.Application': defs[0], 'BDCore.SoftwareTechnology': defs[1] }) : [];
    openReview(inventory, plan, owners, earlier, missing);
  } catch (error) {
    problems.textContent = `Couldn’t check the environment: ${message(error)}`;
  } finally {
    button.disabled = false;
    button.textContent = 'Check environment';
  }
}

function openReview(inventory: Parameters<typeof review>[0], plan: Plan, owners: string | undefined, earlier: EarlierSample, missing: SeedType[]): void {
  const r = review(inventory, plan, owners, missing);
  const names = (list: string[]) => list.map((x) => `<span class="attr">${esc(x)}</span>`).join(', ');
  const old = earlier.ids.length;
  const objects = (count: number) => `${n(count)} ${count === 1 ? 'object' : 'objects'}`;
  const text = {
    alongside: 'The sample is <strong>added alongside</strong> what’s here. Nothing that exists is changed or removed, and APM Seed can’t undo the run: remove the sample in Unify if you change your mind.',
    replace: `The earlier sample is <strong>deleted first</strong>: ${objects(old)}, with their relations and attribute values. Only once that has finished is the new sample added. Everything else here stays. Deleting can’t be undone.`,
    ackAlongside: 'I understand the sample is added to an environment that already contains data.',
    ackReplace: `I understand ${objects(old)} are deleted permanently before the sample is added.`,
    writesAlongside: `${n(r.writes)} changes in all, written in small batches. Keep this tab open until it’s done.`,
    writesReplace: `${objects(old)} deleted, then ${n(r.writes)} changes, written in small batches. Keep this tab open until it’s done.`,
  };
  const clearOption = !old
    ? ''
    : old > MAX_DELETES
      ? `<p class="clear muted small">${objects(old)} here have the sample’s names (${esc(describeEarlier(earlier))}): more than the ${n(MAX_DELETES)} one run may delete, so APM Seed can’t delete them first. Remove some in Unify, then check again.</p>`
      : `<label class="check clear"><input type="checkbox" data-clear /><span><strong>Delete the earlier sample first</strong><span class="hint">The ${esc(describeEarlier(earlier))} here with the sample’s names, copies included, with their relations and attribute values. Everything else stays.</span></span></label>`;
  const dialog = document.createElement('dialog');
  dialog.className = `review ${r.hasData ? 'has-data' : 'empty'}`;
  dialog.setAttribute('aria-labelledby', 'review-title');
  dialog.innerHTML = `
    <form method="dialog">
      <p class="eyebrow">${esc(target!.label)}</p>
      <h2 id="review-title" tabindex="-1">${r.hasData ? '⚠️ ' : ''}${esc(r.headline)}</h2>
      ${
        r.hasData
          ? `<p data-intro>${text.alongside}</p>`
          : '<p>Nothing is here yet, so the sample becomes the whole portfolio.</p>'
      }
      <table class="existing">
        <caption>In the environment now</caption>
        <tbody>${r.existing.map((e) => `<tr><th scope="row">${esc(e.label)}</th><td>${n(e.count)}</td></tr>`).join('')}</tbody>
      </table>
      ${r.clashes.length ? `<div class="clashes" data-clashes><strong>Names that will appear twice</strong><ul>${r.clashes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul><p class="muted small">APM Seed creates new objects; it doesn’t merge into ones with the same name. Was the sample added here before?</p></div>` : ''}
      <h3>What APM Seed adds</h3>
      ${r.apmWarning ? `<div class="clashes" data-apm-warning><strong>APM’s attributes aren’t here</strong><p>${esc(r.apmWarning)}</p></div>` : ''}
      <ul class="adds">${r.adds.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
      ${
        r.values.length
          ? `<details class="values-filled"><summary>Which attributes get values</summary>${r.values
              .map(
                (v) => `<p><strong>${esc(v.label)}</strong></p><ul>
                  ${v.fromData.length ? `<li>From the source data, made up where it has no value: ${names(v.fromData)}</li>` : ''}
                  ${v.profile.length ? `<li>Worked out to agree with each other (fits with TIME; AI scores with the AI scoring guide): ${names(v.profile)}</li>` : ''}
                  ${v.madeUp.length ? `<li>Made up: ${names(v.madeUp)}</li>` : ''}
                </ul>`,
              )
              .join('')}</details>`
          : ''
      }
      ${clearOption}
      <p class="muted small" data-writes>${text.writesAlongside}</p>
      ${
        r.hasData
          ? `<label class="check ack"><input type="checkbox" data-ack /><span data-ack-text>${text.ackAlongside}</span></label>`
          : ''
      }
      <div class="row end">
        <button value="cancel" formnovalidate>Cancel</button>
        <button class="primary" value="seed" data-seed ${r.hasData ? 'disabled' : ''}>Add the sample</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const go = dialog.querySelector<HTMLButtonElement>('[data-seed]')!;
  const ack = dialog.querySelector<HTMLInputElement>('[data-ack]');
  const clear = dialog.querySelector<HTMLInputElement>('[data-clear]');
  ack?.addEventListener('change', () => (go.disabled = !ack.checked));
  // Choosing to delete changes what is confirmed, so the tick has to be given again.
  clear?.addEventListener('change', () => {
    const replace = clear.checked;
    dialog.querySelector('[data-intro]')!.innerHTML = replace ? text.replace : text.alongside;
    dialog.querySelector('[data-ack-text]')!.textContent = replace ? text.ackReplace : text.ackAlongside;
    dialog.querySelector('[data-writes]')!.textContent = replace ? text.writesReplace : text.writesAlongside;
    dialog.querySelector<HTMLElement>('[data-clashes]')?.toggleAttribute('hidden', replace);
    dialog.classList.toggle('deleting', replace);
    go.textContent = replace ? `Delete ${objects(old)} and add the sample` : 'Add the sample';
    if (ack) ack.checked = false;
    go.disabled = true;
  });
  dialog.addEventListener('close', () => {
    const confirmed = dialog.returnValue === 'seed';
    const deletes = clear?.checked ? earlier.ids : [];
    dialog.remove();
    if (confirmed) void seed({ ...plan, deletes });
  });
  dialog.showModal();
  // The heading, not a button: the warning at the top stays in view.
  dialog.querySelector<HTMLElement>('#review-title')!.focus();
}

// ── Update owners: check, then review ──

async function checkOwners(button: HTMLButtonElement): Promise<void> {
  const t = target!;
  const problems = app.querySelector<HTMLElement>('[data-owner-problems]')!;
  problems.textContent = '';
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const [people, defs] = await Promise.all([
      t.people().catch((error: unknown) => {
        throw new Error(`Couldn’t list the people in this environment: ${message(error)}`);
      }),
      Promise.all(SEED_TYPES.map((type) => t.definitions(type))),
    ]);
    if (!people.length) {
      problems.textContent = 'Nobody has an account in this environment yet, so there’s no one to make owner. Invite colleagues in Unify Management first.';
      return;
    }
    const fields = Object.fromEntries(SEED_TYPES.map((type, i) => [type, ownerFields(defs[i]!)])) as Record<SeedType, ReturnType<typeof ownerFields>>;
    if (SEED_TYPES.every((type) => !fields[type].length)) {
      problems.textContent = 'This environment has no owner attributes on applications, technologies or capabilities: text attributes with owner, responsible, contact or steward in their name.';
      return;
    }
    const names = sampleNames();
    const objects = (await Promise.all(SEED_TYPES.map((type) => (fields[type].length ? t.objectsNamed(type, names[type], [...new Set(fields[type].map((f) => f.categoryId))]) : [])))).flat();
    const plan = planOwners({ objects, fields, people, rng: mulberry32((Math.random() * 2 ** 32) >>> 0) });
    if (!plan.writes) {
      problems.textContent = 'None of the sample’s objects with owner attributes are here. Add the sample first.';
      return;
    }
    if (plan.writes > MAX_OWNER_WRITES) {
      problems.textContent = `${n(plan.writes)} objects have the sample’s names (it was added more than once): more than the ${n(MAX_OWNER_WRITES)} one update may change. Remove the extra copies in Unify first.`;
      return;
    }
    openOwnerReview(plan);
  } catch (error) {
    problems.textContent = message(error);
  } finally {
    button.disabled = false;
    button.textContent = 'Check owners';
  }
}

function openOwnerReview(plan: OwnerPlan): void {
  const r = ownerReview(plan);
  const dialog = document.createElement('dialog');
  dialog.className = 'review has-data';
  dialog.setAttribute('aria-labelledby', 'review-title');
  dialog.innerHTML = `
    <form method="dialog">
      <p class="eyebrow">${esc(target!.label)}</p>
      <h2 id="review-title" tabindex="-1">⚠️ ${esc(r.headline)}</h2>
      <p>This <strong>changes existing objects</strong>: every owner field on them gets a new value, including owners someone set by hand. Their other values stay as they are, objects that aren’t from the sample aren’t touched, and APM Seed can’t undo it.</p>
      <h3>What changes</h3>
      <ul class="adds">${r.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <p>${esc(r.people)}</p>
      <p class="muted small">${n(plan.writes)} changes in all, written in small batches. Keep this tab open until it’s done.</p>
      <label class="check ack"><input type="checkbox" data-ack /><span>I understand the current owners on these objects are replaced.</span></label>
      <div class="row end">
        <button value="cancel" formnovalidate>Cancel</button>
        <button class="primary" value="update" data-update disabled>Update owners</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const go = dialog.querySelector<HTMLButtonElement>('[data-update]')!;
  dialog.querySelector<HTMLInputElement>('[data-ack]')!.addEventListener('change', (e) => (go.disabled = !(e.target as HTMLInputElement).checked));
  dialog.addEventListener('close', () => {
    const confirmed = dialog.returnValue === 'update';
    dialog.remove();
    if (!confirmed) return;
    const total = SEED_TYPES.reduce((s, t) => s + plan.objects[t], 0);
    void write(
      { objects: [], updates: plan.updates, relations: [], counts: { applications: 0, technologies: 0, capabilities: 0, attributeUpdates: plan.writes, hierarchy: 0, enables: 0, dependsOn: 0 }, valuesAsked: true, filled: noValuesFilled(), writes: plan.writes },
      {
        eyebrow: 'Updating owners',
        title: `Updating owners in ${target!.label}`,
        done: [`${n(plan.fields)} owner fields on ${n(total)} objects`, `Shared among ${n(plan.people.length)} ${plan.people.length === 1 ? 'person' : 'people'}`],
        stopped: 'The objects updated before it stopped keep their new owners; the rest keep their old ones. Running it again gives every object a fresh owner.',
      },
    );
  });
  dialog.showModal();
  dialog.querySelector<HTMLElement>('#review-title')!.focus();
}

// ── Seed ──

function seed(plan: Plan): Promise<void> {
  const c = plan.counts;
  return write(plan, {
    eyebrow: 'Adding the sample',
    title: `Seeding ${target!.label}`,
    done: [
      plan.deletes?.length ? `Deleted the earlier sample: ${n(plan.deletes.length)} ${plan.deletes.length === 1 ? 'object' : 'objects'}, with their relations` : '',
      c.applications || c.technologies ? `${n(c.applications)} applications and ${n(c.technologies)} technologies` : '',
      c.attributeUpdates ? `Attribute values on ${n(c.attributeUpdates)} objects` : '',
      c.capabilities ? `${n(c.capabilities)} capabilities` : '',
      c.hierarchy + c.enables + c.dependsOn ? `${n(c.hierarchy + c.enables + c.dependsOn)} relations` : '',
    ].filter(Boolean),
    stopped: 'Check the environment again and tick “Delete the earlier sample first” to clear what was written and start over.',
  });
}

interface WriteView {
  eyebrow: string;
  title: string;
  /** What the summary lists when it's done. */
  done: string[];
  /** What to do after a failure. */
  stopped: string;
}

/** Writes a plan with a progress bar, then a summary (or how far it got). */
async function write(plan: Plan, view: WriteView): Promise<void> {
  const t = target!;
  const total = (plan.deletes?.length ?? 0) + plan.writes;
  app.innerHTML = `
    <section class="page">
      ${header()}
      <div class="page-head">
        <p class="eyebrow">${esc(view.eyebrow)}</p>
        <h1>${esc(view.title)}</h1>
      </div>
      <div class="panel progress" aria-live="polite">
        <p class="step">Starting…</p>
        <progress max="${total}" value="0"></progress>
        <p class="muted small count">0 of ${n(total)}</p>
      </div>
    </section>`;
  wireHeader();
  const step = app.querySelector<HTMLElement>('.step')!;
  const bar = app.querySelector<HTMLProgressElement>('progress')!;
  const count = app.querySelector<HTMLElement>('.count')!;
  const leave = (e: BeforeUnloadEvent) => e.preventDefault();
  window.addEventListener('beforeunload', leave);
  try {
    await runPlan(t, plan, (p) => {
      step.textContent = p.step;
      bar.value = p.done;
      count.textContent = `${n(p.done)} of ${n(p.total)}`;
    });
    finish(view.done);
  } catch (error) {
    const written = error instanceof SeedError ? error.written : 0;
    app.querySelector('.progress')!.innerHTML = `
      <h2 class="bad">Stopped</h2>
      <p>${esc(message(error))}</p>
      <p class="muted">${n(written)} of ${n(total)} changes were made before it stopped; they stay that way. ${esc(view.stopped)}</p>
      <div class="row"><a class="button primary" href="${esc(home())}">Back to the start</a></div>`;
  } finally {
    window.removeEventListener('beforeunload', leave);
  }
}

function finish(done: string[]): void {
  const address = connection?.address;
  app.querySelector('.progress')!.innerHTML = `
    <h2 class="good">✓ Done</h2>
    <ul class="adds">${done.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
    <div class="row">
      ${address ? `<a class="button primary" href="${esc(address)}" target="_blank" rel="noopener">Open Unify</a>` : ''}
      <a class="button" href="${esc(home())}">Back to the start</a>
    </div>`;
}

void start();
