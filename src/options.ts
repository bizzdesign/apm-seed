import { DATASET, DEFAULT_OPTIONS } from './plan';
import { type Options } from './types';

/**
 * The options form: what to seed. Reads back into {@link Options}; the choice
 * is remembered in this browser.
 */

const KEY = 'apmseed.options';

export function savedOptions(): Options {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Options>;
    return { ...DEFAULT_OPTIONS, ...saved };
  } catch {
    return { ...DEFAULT_OPTIONS };
  }
}

export function saveOptions(o: Options): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    // Blocked storage: the defaults come back next time.
  }
}

const check = (name: keyof Options, label: string, hint: string, o: Options) => `
  <label class="check">
    <input type="checkbox" name="${name}" ${o[name] ? 'checked' : ''} />
    <span><strong>${label}</strong><span class="hint">${hint}</span></span>
  </label>`;

export function optionsHtml(o: Options): string {
  return `
    <fieldset class="choices">
      <legend>What to add</legend>
      ${check('portfolio', 'Applications and technologies', 'Names and descriptions of a mid-size company’s estate.', o)}
      <div class="counts" data-needs="portfolio">
        <label>Applications <input type="number" name="applications" min="0" max="${DATASET.apps.length}" value="${o.applications}" /> <span class="muted">of ${DATASET.apps.length}</span></label>
        <label>Technologies <input type="number" name="technologies" min="0" max="${DATASET.techs.length}" value="${o.technologies}" /> <span class="muted">of ${DATASET.techs.length}</span></label>
      </div>
      ${check('attributes', 'Attribute values', 'Fills the attributes this environment defines for applications and technologies: lifecycle, criticality, cost, dates and so on.', o)}
      ${check('owners', 'Owners and responsible people', 'Fills attributes that hold a person.', o)}
      <div class="sub" data-needs="owners">
        ${check('realPeople', 'Use the people in this environment', 'Owners become the names of real colleagues. A new environment usually has few people, so names repeat; leave it off for a richer-looking sample, and use Update owners below once more people have joined.', o)}
      </div>
      ${check('capabilities', 'Capability model', '10 domains and 57 capabilities, linked to the applications and technologies they enable.', o)}
      ${check('appTech', 'Application → technology links', 'Which technologies each application depends on.', o)}
    </fieldset>`;
}

export function readOptions(form: HTMLElement): Options {
  const box = (name: keyof Options) => form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.checked ?? false;
  const num = (name: keyof Options, max: number) => {
    const v = Number(form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value);
    return Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : max;
  };
  return {
    applications: num('applications', DATASET.apps.length),
    technologies: num('technologies', DATASET.techs.length),
    portfolio: box('portfolio'),
    attributes: box('attributes'),
    owners: box('owners'),
    realPeople: box('realPeople'),
    capabilities: box('capabilities'),
    appTech: box('appTech'),
  };
}

/** Greys out what depends on an unticked choice. */
export function syncOptions(form: HTMLElement): void {
  form.querySelectorAll<HTMLElement>('[data-needs]').forEach((el) => {
    const on = form.querySelector<HTMLInputElement>(`[name="${el.dataset.needs}"]`)?.checked ?? false;
    el.classList.toggle('off', !on);
    el.querySelectorAll('input').forEach((i) => (i.disabled = !on));
  });
}
