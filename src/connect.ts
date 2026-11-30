import { logoSvg } from './brand';
import {
  CLIENT_ID_PROBLEM,
  appClientsUrl,
  type Connection,
  type ConnectionDraft,
  type EnvValues,
  envJsUrl,
  isClientId,
  normaliseAddress,
  parseEnvJs,
  problems,
  removeConnection,
  saveConnection,
  savedConnections,
  suggestName,
} from './connection';
import { lookUpEnv } from './envjs';
import { esc } from './sdk';

/**
 * The first step for anyone without a connection: pick a saved one, or add
 * one from their Unify address: the connection details (env.js) are looked
 * up from it, with pasting and typing as fallbacks. The full walk-through is
 * the help page.
 */

/** Unify Management's address from the last lookup on this page, for the help page's link (it has no connection yet). */
let lastManagementUrl: string | undefined;
export const lookedUpManagementUrl = () => lastManagementUrl;

/** “Unify Management › App clients”, as a link to that page when its address is known. */
export function appClientsLink(managementUrl: string | undefined): string {
  const url = appClientsUrl(managementUrl);
  return url ? `<a href="${esc(url)}" target="_blank" rel="noopener">Unify Management › App clients</a>` : 'Unify Management › App clients';
}

export interface ConnectOptions {
  builtIn?: Connection;
  /** Sign in with this connection (the page reloads into it). */
  use(connection: Connection): void;
  /** Why we're here, e.g. a sign-in that failed. */
  notice?: string;
}

export function renderConnect(app: HTMLElement, o: ConnectOptions): void {
  const saved = [...(o.builtIn ? [o.builtIn] : []), ...savedConnections()];
  app.innerHTML = `
    <section class="page connect">
      <header class="top">
        <span class="brand"><span class="unify-logo" role="img" aria-label="Unify">${logoSvg()}</span><span class="brand-sep" aria-hidden="true"></span>APM Seed</span>
        <nav class="links"><a href="#help">How it works</a><a href="?demo">Try the demo</a></nav>
      </header>
      <div class="page-head">
        <p class="eyebrow">Connect</p>
        <h1>Fill an APM environment with a sample portfolio</h1>
        <p class="lead">APM Seed signs you in to your own Unify environment and adds a realistic sample: applications, technologies, attribute values, owners, a capability model and the links between them. It checks what’s already there and asks before it writes anything. First time here? Your Unify admin adds APM Seed once; <a href="#help">here’s how</a>.</p>
      </div>
      ${o.notice ? `<p class="notice bad" role="alert">${esc(o.notice)}</p>` : ''}
      ${
        saved.length
          ? `<div class="panel">
              <h2>Your connections</h2>
              <ul class="saved">${saved
                .map(
                  (c) => `
                <li>
                  <div class="who"><strong>${esc(c.name)}</strong><span class="muted">${esc(c.address ? new URL(c.address).host : new URL(c.graphqlUrl).host)}</span></div>
                  <div class="row">
                    <button class="primary" data-use="${esc(c.id)}">Sign in</button>
                    ${c.builtIn ? '' : `<button class="ghost" data-remove="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">Remove</button>`}
                  </div>
                </li>`,
                )
                .join('')}</ul>
            </div>`
          : ''
      }
      <form class="panel add" novalidate>
        <h2>${saved.length ? 'Add another connection' : 'Add your connection'}</h2>
        <ol class="steps">
          <li>
            <label for="address">Your Unify address <span class="req">Required</span></label>
            <p class="hint" id="address-hint">The address you open Unify on. APM Seed looks up the rest.</p>
            <div class="inline">
              <input id="address" name="address" type="url" inputmode="url" autocomplete="url" placeholder="https://yourcompany.unify.cloud" required aria-describedby="address-hint address-error" />
              <button type="button" id="lookup">Look up</button>
            </div>
            <p class="field-error" id="address-error" hidden></p>
            <p class="found" aria-live="polite"></p>
          </li>
          <li>
            <label for="appClientId">App client ID from your admin</label>
            <p class="hint" id="appClientId-hint">Your Unify admin creates it once in <span data-app-clients>${appClientsLink(lastManagementUrl)}</span> and shares it. Leave it empty if your admin added APM Seed under MCP Server Callbacks instead.</p>
            <input id="appClientId" name="appClientId" autocomplete="off" spellcheck="false" placeholder="26 letters and digits" aria-describedby="appClientId-hint appClientId-error" />
            <p class="field-error" id="appClientId-error" hidden></p>
          </li>
          <li>
            <label for="name">Name this connection <span class="muted">(optional)</span></label>
            <p class="hint">Leave it empty to use your environment’s name.</p>
            <input id="name" name="name" placeholder="e.g. Acme demo" />
          </li>
        </ol>
        <details class="values">
          <summary>Connection details</summary>
          <p class="hint">Filled in by the lookup. If it can’t reach your Unify, <a id="open-env" target="_blank" rel="noopener" aria-disabled="true">open your connection details</a>, select everything (Ctrl/⌘ A), copy it, and paste it here:</p>
          <textarea id="envjs" name="envjs" rows="3" spellcheck="false" placeholder="globalThis.envConfig = { appSyncUrl: '…', … }"></textarea>
          <p class="hint">Or copy them from Unify Management › Configuration.</p>
          <label for="graphqlUrl">GraphQL URL <span class="muted">(appSyncUrl · GraphQL Endpoint)</span></label>
          <input id="graphqlUrl" name="graphqlUrl" type="url" placeholder="https://yourcompany.api.svc.unify.cloud/graphql" />
          <label for="cognitoDomain">Sign-in domain <span class="muted">(cognitoDomain · Domain)</span></label>
          <input id="cognitoDomain" name="cognitoDomain" placeholder="…auth.eu-central-1.amazoncognito.com" />
          <label for="userPoolId">User pool ID <span class="muted">(cognitoUserPoolId · UserPool ID)</span></label>
          <input id="userPoolId" name="userPoolId" placeholder="eu-central-1_AbC123dEf" />
          <label for="clientId">Unify’s own app client ID <span class="muted">(cognitoClientId · Default App Client ID; used when step 2 is empty)</span></label>
          <input id="clientId" name="clientId" autocomplete="off" spellcheck="false" placeholder="26 letters and digits" />
        </details>
        <ul class="problems bad" role="alert"></ul>
        <div class="row"><button class="primary big" type="submit">Save and sign in</button></div>
        <p class="muted small">Saved in this browser only, so next time you just pick it. Nothing here is secret. Your Unify admin adds APM Seed once first; <a href="#help">see how</a>.</p>
      </form>
    </section>`;

  const form = app.querySelector<HTMLFormElement>('form.add')!;
  const field = (name: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!;
  const openEnv = app.querySelector<HTMLAnchorElement>('#open-env')!;
  const found = app.querySelector<HTMLElement>('.found')!;
  const values = app.querySelector<HTMLDetailsElement>('details.values')!;
  const lookupButton = app.querySelector<HTMLButtonElement>('#lookup')!;
  const appClients = app.querySelector<HTMLElement>('[data-app-clients]')!;
  let nameTouched = false;
  let lookedUp = '';
  let managementUrl = lastManagementUrl;

  const suggest = () => {
    if (!nameTouched) field('name').value = suggestName(field('address').value, field('graphqlUrl').value);
  };

  /** Puts found values in the fields and says what's still missing. */
  const fill = (v: EnvValues, from: string) => {
    const got: [string, string | undefined, string][] = [
      ['graphqlUrl', v.appSyncUrl, 'GraphQL URL'],
      ['cognitoDomain', v.cognitoDomain, 'sign-in domain'],
      ['userPoolId', v.cognitoUserPoolId, 'user pool ID'],
    ];
    for (const [name, value] of got) if (value) field(name).value = value;
    // Unify's own client: only needed for the MCP Server Callbacks route, so not missing when absent.
    if (v.cognitoClientId) field('clientId').value = v.cognitoClientId;
    // Only some env.js files say where Unify Management is; without it the hint stays plain text.
    managementUrl = appClientsUrl(v.unifyManagementUrl) ? v.unifyManagementUrl : undefined;
    lastManagementUrl = managementUrl;
    appClients.innerHTML = appClientsLink(managementUrl);
    const missing = got.filter(([, value]) => !value).map(([, , label]) => label);
    found.innerHTML = missing.length
      ? `<span class="bad">Found part of the details ${esc(from)}; missing the ${esc(missing.join(', '))}. Fill them in under Connection details.</span>`
      : `<span class="good">✓ Found your connection details ${esc(from)}.</span>`;
    if (missing.length) values.open = true;
    suggest();
  };

  const syncLink = () => {
    const address = normaliseAddress(field('address').value);
    if (address) {
      openEnv.href = envJsUrl(address);
      openEnv.removeAttribute('aria-disabled');
    } else {
      openEnv.removeAttribute('href');
      openEnv.setAttribute('aria-disabled', 'true');
    }
    return address;
  };

  const lookup = async () => {
    const address = syncLink();
    if (!address || address === lookedUp) return;
    lookedUp = address;
    found.innerHTML = `<span class="muted">Looking up ${esc(new URL(address).host)}…</span>`;
    lookupButton.disabled = true;
    try {
      fill(await lookUpEnv(address), `on ${new URL(address).host}`);
    } catch (error) {
      lookedUp = '';
      found.innerHTML = `<span class="bad">${esc(error instanceof Error ? error.message : String(error))} You can paste the details instead.</span>`;
      values.open = true;
    } finally {
      lookupButton.disabled = false;
    }
  };

  field('address').addEventListener('input', () => {
    syncLink();
    suggest();
  });
  field('address').addEventListener('change', () => void lookup());
  field('address').addEventListener('keydown', (e) => {
    if ((e as KeyboardEvent).key === 'Enter') {
      e.preventDefault();
      void lookup();
    }
  });
  lookupButton.addEventListener('click', () => {
    lookedUp = '';
    void lookup();
  });

  field('envjs').addEventListener('input', () => {
    if (!field('envjs').value.trim()) return;
    const v = parseEnvJs(field('envjs').value);
    if (!v.appSyncUrl && !v.cognitoDomain && !v.cognitoUserPoolId && !v.cognitoClientId) {
      found.innerHTML = '<span class="bad">That doesn’t look like the connection details. Paste the whole page that opened, or fill in the fields.</span>';
      return;
    }
    fill(v, 'in what you pasted');
  });

  field('name').addEventListener('input', () => (nameTouched = true));

  /** A message under a required field, or none. */
  const fieldError = (name: 'address' | 'appClientId', text = '') => {
    const box = app.querySelector<HTMLElement>(`#${name}-error`)!;
    box.textContent = text;
    box.hidden = !text;
    field(name).toggleAttribute('aria-invalid', !!text);
  };
  for (const name of ['address', 'appClientId'] as const) field(name).addEventListener('input', () => fieldError(name));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const box = app.querySelector<HTMLElement>('.problems')!;
    box.innerHTML = '';
    const address = field('address').value.trim();
    // The address can stay empty only when the details were pasted or typed instead.
    const addressError = address
      ? normaliseAddress(address)
        ? ''
        : 'That isn’t a web address. It looks like https://yourcompany.unify.cloud.'
      : field('graphqlUrl').value.trim()
        ? ''
        : 'Enter the address you open Unify on.';
    fieldError('address', addressError);
    const entered = field('appClientId').value.trim();
    // A client ID that was typed must be one; an empty one is checked after the lookup, which finds Unify's own client.
    fieldError('appClientId', !entered || isClientId(entered) ? '' : CLIENT_ID_PROBLEM);
    const invalid = form.querySelector<HTMLInputElement>('[aria-invalid]');
    if (invalid) {
      invalid.focus();
      return;
    }
    if (address && (!field('graphqlUrl').value.trim() || (!entered && !field('clientId').value.trim()))) await lookup();
    // Empty step 2: the MCP Server Callbacks route, through Unify's own client.
    const clientId = entered || field('clientId').value.trim();
    if (!isClientId(clientId)) {
      fieldError('appClientId', CLIENT_ID_PROBLEM);
      field('appClientId').focus();
      return;
    }
    if (!field('name').value.trim()) field('name').value = suggestName(address, field('graphqlUrl').value) || 'My Unify';
    const draft: ConnectionDraft = {
      name: field('name').value,
      address: field('address').value || undefined,
      graphqlUrl: field('graphqlUrl').value,
      cognitoDomain: field('cognitoDomain').value,
      userPoolId: field('userPoolId').value,
      // The admin's Authorization code app client for APM Seed; else Unify's own (MCP Server Callbacks route).
      clientId,
      managementUrl,
    };
    // Only the connection details can still be wrong here: the lookup found part of them, or none.
    const list = problems(draft);
    box.innerHTML = list.map((p) => `<li>${esc(p)}</li>`).join('');
    if (list.length) {
      values.open = true;
      return;
    }
    o.use(saveConnection(draft));
  });

  app.querySelectorAll<HTMLButtonElement>('[data-use]').forEach((b) =>
    b.addEventListener('click', () => {
      const c = saved.find((x) => x.id === b.dataset.use);
      if (c) o.use(c);
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((b) =>
    b.addEventListener('click', () => {
      const c = saved.find((x) => x.id === b.dataset.remove);
      if (!c || !confirm(`Remove “${c.name}” from this browser? You can add it again later.`)) return;
      removeConnection(c.id);
      renderConnect(app, o);
    }),
  );

  (saved.length ? app.querySelector<HTMLButtonElement>('[data-use]') : field('address'))?.focus();
}
