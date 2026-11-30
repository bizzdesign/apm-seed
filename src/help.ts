import { logoSvg } from './brand';
import { appClientsLink } from './connect';
import { appClientsUrl, configurationUrl } from './connection';
import { esc } from './sdk';

/**
 * How to set APM Seed up and use it: what the admin does once, what everyone
 * else does, and what to do when it doesn't work. `redirect` is this page's
 * own address, which the admin must register exactly.
 */
export function renderHelp(app: HTMLElement, o: { redirect: string; back: string; backLabel: string; section?: string; managementUrl?: string }): void {
  const copy = (value: string) =>
    `<span class="copy"><code>${esc(value)}</code><button type="button" class="small" data-copy="${esc(value)}">Copy</button></span>`;

  app.innerHTML = `
    <section class="page help">
      <header class="top">
        <span class="brand"><span class="unify-logo" role="img" aria-label="Unify">${logoSvg()}</span><span class="brand-sep" aria-hidden="true"></span>APM Seed</span>
        <nav class="links"><a href="${esc(o.back)}">${esc(o.backLabel)}</a><a href="?demo">Try the demo</a></nav>
      </header>

      <div class="page-head">
        <p class="eyebrow">How it works</p>
        <h1>APM Seed: a sample portfolio in minutes</h1>
        <p class="lead">APM Seed fills an APM environment in Unify with a realistic sample: 110 applications and 24 technologies with attribute values and owners, a capability model of 67 capabilities, and the links between them. Use it to demo or test APM without entering data by hand.</p>
      </div>

      <nav class="toc panel" aria-label="On this page">
        <a href="#need">What you need</a>
        <a href="#admin">For admins: add APM Seed once</a>
        <a href="#connect-steps">For everyone: connect</a>
        <a href="#next-time">Next time</a>
        <a href="#start-over">Starting over</a>
        <a href="#owners">Updating owners later</a>
        <a href="#privacy">What APM Seed writes</a>
        <a href="#trouble">If it doesn’t work</a>
      </nav>

      <article class="panel" id="need">
        <h2>What you need</h2>
        <ul>
          <li><strong>Your Unify address</strong>, the one you open Unify on, e.g. <code>https://yourcompany.unify.cloud</code>. APM Seed looks up the connection details from it.</li>
          <li><strong>Your own Unify account, allowed to edit the model.</strong> You sign in as yourself, and APM Seed writes as you, so your account needs rights to create elements and relations.</li>
          <li><strong>APM Seed added once by your Unify admin</strong> (below), usually as an app client whose ID they share with you. Until then, signing in stops with an error on your Unify’s sign-in page.</li>
        </ul>
      </article>

      <article class="panel" id="admin">
        <h2>For admins: add APM Seed once</h2>
        <p>Your Unify only sends people back to addresses it knows. Tell it about APM Seed in one of two ways. You need the system administrator role.</p>
        <h3>Recommended: an app client for APM Seed</h3>
        <ol class="howto">
          <li>${appClientsUrl(o.managementUrl) ? `Open ${appClientsLink(o.managementUrl)}.` : 'Open <strong>Unify Management</strong> and go to <strong>App clients</strong>. (With your Unify address entered on the connect page, this becomes a link straight to it.)'}</li>
          <li>Choose <strong>Create</strong>, name it <strong>APM Seed</strong>, and pick the <strong>Authorization code</strong> flow. (Not client credentials: people sign in as themselves, so it has no secret and no roles of its own.)</li>
          <li>Under <strong>Redirect URLs</strong>, add exactly: ${copy(o.redirect)} Add the same address as a <strong>sign-out URL</strong>.</li>
          <li>Save, and copy the new client’s <strong>Client ID</strong>.</li>
          <li>Share the client ID with your colleagues, with your Unify address and a link to this page. They enter it under <em>App client ID from your admin</em>.</li>
        </ol>
        <p class="muted small">Needs a Unify from late November 2026 or newer. An Authorization code client created before that shows “Login pages unavailable” when signing in: delete it and create it again. The sign-in page uses Cognito’s standard look for now. To remove APM Seed, delete the app client; nobody can sign in through it after that.</p>
        <h3>Alternative: through Unify’s own sign-in client</h3>
        <ol class="howto">
          <li>${configurationUrl(o.managementUrl) ? `Open <a href="${esc(configurationUrl(o.managementUrl)!)}" target="_blank" rel="noopener">Unify Management › Configuration</a>.` : 'In <strong>Unify Management</strong>, choose <strong>Configuration</strong> in the menu.'}</li>
          <li>Scroll to <strong>MCP Integration Configuration</strong>, then <strong>MCP Server Callbacks</strong>.</li>
          <li>In the field showing <code>https://example.com/api/callback</code>, enter exactly ${copy(o.redirect)} and press Enter.</li>
          <li>There’s no client ID to share: people leave <em>App client ID from your admin</em> empty, and APM Seed uses Unify’s own client, which the lookup finds.</li>
        </ol>
        <p class="muted small">Not under AI co-worker › MCP endpoints: that page registers servers the assistant calls, and adding APM Seed there doesn’t let anyone sign in. Either way, the address must match to the character, including <code>https://</code> and the trailing slash.</p>
      </article>

      <article class="panel" id="connect-steps">
        <h2>For everyone: connect</h2>
        <ol class="howto">
          <li>Open APM Seed. The first time, it asks for your connection.</li>
          <li>Type your <strong>Unify address</strong> and press Enter (or <strong>Look up</strong>). APM Seed reads your Unify’s public connection details and says when it found them.</li>
          <li>Paste the <strong>app client ID</strong> your admin shared. If they set APM Seed up through MCP Server Callbacks, leave it empty.</li>
          <li>Keep or change the <strong>name</strong>, and choose <strong>Save and sign in</strong>. You sign in on your own Unify’s sign-in page and come straight back.</li>
          <li>Choose what to add and press <strong>Check environment</strong>. Review what’s there and what will be added, then <strong>Add the sample</strong>.</li>
        </ol>
        <p class="muted small">If the lookup can’t reach your Unify (a strict network, say), open <strong>Connection details</strong>: follow the link to your connection details, select everything, copy it and paste it in. Or type the values; an admin finds them in Unify Management › Configuration (GraphQL Endpoint, Domain, UserPool ID, Default App Client ID).</p>
      </article>

      <article class="panel" id="next-time">
        <h2>Next time</h2>
        <ul>
          <li>Your connection is remembered in this browser: open APM Seed and you’re signed straight in, or asked to sign in again when your session has expired.</li>
          <li><strong>Switch</strong> (top of the page) takes you back to your connections: pick another one, add one for a second environment, or remove one.</li>
          <li><strong>Sign out</strong> makes this browser forget your sign-in and takes you back to your connections. Your Unify sign-in itself can last up to an hour; sign out in Unify to end it, and on a shared computer also remove the connection.</li>
          <li>On another browser or computer you add the connection once more.</li>
        </ul>
      </article>

      <article class="panel" id="start-over">
        <h2>Starting over: delete the earlier sample first</h2>
        <p>If the sample was added here before (for example by a run that stopped halfway, or an older version of APM Seed), the review offers <strong>Delete the earlier sample first</strong>. Tick it to replace the earlier sample instead of adding a second copy next to it.</p>
        <h3>What it does</h3>
        <ul>
          <li>It finds the applications, technologies and capabilities whose name is one of the sample’s, every copy included, and says how many there are of each.</li>
          <li>When you tick it, the review says exactly how many objects are deleted, and you tick again that you understand they’re deleted permanently. The button then reads <em>Delete … and add the sample</em>.</li>
          <li>It deletes those objects first, with their relations, attribute values and their places in views. Only once that has finished does it add the new sample. If deleting stops partway, nothing new is added.</li>
          <li>Everything else stays: objects with other names, other element types, and views themselves.</li>
        </ul>
        <h3>What it needs</h3>
        <ul>
          <li><strong>Objects with the sample’s names.</strong> It recognises the sample by name only, so an object you made yourself with one of those names (say “Human Resources”) is deleted too. The review lists the counts per type; check them before you tick.</li>
          <li><strong>At most 500 of them.</strong> If more objects have the sample’s names (the sample was added three or more times), the option isn’t offered: remove some in Unify, then check again.</li>
          <li><strong>An account allowed to delete in the model</strong>, as well as create in it.</li>
        </ul>
        <p class="muted small">Deleting can’t be undone. If the objects matter, export the model first.</p>
      </article>

      <article class="panel" id="owners">
        <h2>Updating owners later</h2>
        <p>A new environment usually has few people with an account, so the sample is often added with sample names as owners (Sarah Chen, Marcus Webb, …). Once your colleagues have joined, <strong>Update owners</strong> (below the choices on the start page) makes them the owners instead.</p>
        <h3>What it does</h3>
        <ul>
          <li>It reads the people who have an account in this environment, the owner attributes of applications, technologies and capabilities, and the objects that have the sample’s names.</li>
          <li>It gives every owner field on those objects one of those people, shared out evenly, so everyone owns about as much. Every owner field gets a new value, including owners someone set by hand.</li>
          <li>Nothing else changes: the objects’ other attribute values are written back as they were, and objects that aren’t from the sample aren’t touched.</li>
          <li>Before writing, it shows how many objects and owner fields change and who becomes owner, and you tick that the current owners are replaced. Run it again whenever more people join; each run shares the owners out afresh.</li>
        </ul>
        <h3>What it needs</h3>
        <ul>
          <li><strong>The sample, added before.</strong> It recognises the sample’s objects by name. Objects you renamed are skipped; if the sample was added more than once, every copy is updated (up to 1,000 objects in one go).</li>
          <li><strong>People with an account here.</strong> An admin invites them in Unify Management. Service and import accounts are left out. Any role can read the list, so you don’t need to be an admin.</li>
          <li><strong>Owner attributes.</strong> Text attributes whose name contains <em>owner</em>, <em>responsible</em>, <em>contact</em>, <em>steward</em>, <em>person</em> or <em>verified by</em>, in any category, built-in ones included. The APM attribute set has them; check the environment’s attribute model if APM Seed finds none.</li>
          <li><strong>An account allowed to edit the model</strong>, as for adding the sample.</li>
        </ul>
        <p class="muted small">Owners are stored as names in text attributes, as when the sample is added: they show who owns what, but aren’t linked to the user accounts themselves.</p>
      </article>

      <article class="panel" id="privacy">
        <h2>What APM Seed writes</h2>
        <ul>
          <li><strong>Only new things when adding the sample.</strong> It creates applications, technologies and capabilities, sets attribute values on the ones it just created, and links them. It never changes, hides or deletes anything that was there before, unless you choose to delete an earlier sample first.</li>
          <li><strong>Deletes, only when you ask.</strong> <em>Delete the earlier sample first</em> deletes the objects with the sample’s names, with their relations, before adding the sample, and only after you confirm the exact number (see <a href="#start-over">Starting over</a>).</li>
          <li><strong>Owner fields, when you update owners.</strong> That separate action changes existing objects, but only the owner fields of objects with the sample’s names, and only after its own review (see <a href="#owners">Updating owners later</a>).</li>
          <li><strong>It checks first.</strong> Before writing, it counts what the environment holds and looks for sample names that exist already. If there is any data, you must confirm that the sample is added alongside it.</li>
          <li><strong>It can’t undo a run.</strong> Running it twice adds the sample twice, unless you tick <em>Delete the earlier sample first</em>.</li>
          <li><strong>It follows your attribute model.</strong> Values are generated for the attributes this environment defines (lifecycle, criticality, cost, dates, owners and so on), built-in categories included. If there’s nothing it knows how to fill, the review says so before anything is written.</li>
          <li><strong>Owners.</strong> Sample names by default. With <em>Use the people in this environment</em>, it reads the names of the people who have an account here and uses those.</li>
          <li><strong>In your browser.</strong> Nothing is sent anywhere but your own Unify, and APM Seed keeps nothing except your connection settings and choices, in your browser.</li>
        </ul>
      </article>

      <article class="panel" id="trouble">
        <h2>If it doesn’t work</h2>
        <dl class="faq">
          <dt>The sign-in page says <code>redirect_mismatch</code> or “An error was encountered”</dt>
          <dd>Your Unify doesn’t know APM Seed’s address for this client. Ask your admin to add exactly ${copy(o.redirect)} as a redirect URL of the APM Seed app client, or under Configuration › MCP Server Callbacks if you left the client ID empty. Check you used the client ID for this environment.</dd>
          <dt>The sign-in page says “Login pages unavailable”</dt>
          <dd>The app client was created before Unify supported it (late November 2026), or your Unify isn’t updated yet. Your admin deletes the client and creates it again; if that doesn’t help, they can use the MCP Server Callbacks route and you leave the client ID empty. Switch, remove the connection, and add it again with the new client ID (or none).</dd>
          <dt>“Couldn’t load …/env.js” after typing the address</dt>
          <dd>Check the address: it’s the one you open Unify on, without anything after the domain. If it’s right, your network may block it; paste the details instead (Connection details).</dd>
          <dt>It stopped half way</dt>
          <dd>What was written stays; the message says how far it got. A common cause is an account that may not edit the model, or a session that expired: sign in again. Running again adds a fresh copy, so remove the partial sample first.</dd>
          <dt>Some names appear twice</dt>
          <dd>The environment had objects with those names already, or the sample was added before. APM Seed always creates new objects.</dd>
          <dt>My connections are gone</dt>
          <dd>They live in this browser; clearing site data or a private window forgets them. Add the connection again.</dd>
        </dl>
        <p>Want to see it first? <a href="?demo">Try the demo</a>: the same steps against a pretend environment, no sign-in needed and nothing written.</p>
      </article>
    </section>`;

  app.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copy!);
        b.textContent = 'Copied';
      } catch {
        b.textContent = 'Select and copy';
      }
      setTimeout(() => (b.textContent = 'Copy'), 2000);
    }),
  );
  // In-page links (#admin, …) scroll within the page instead of changing the route.
  app.querySelectorAll<HTMLAnchorElement>('.toc a, #privacy a[href^="#"]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      app.querySelector(a.getAttribute('href')!)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }),
  );
  const section = o.section ? app.querySelector(`#${CSS.escape(o.section)}`) : null;
  if (section) section.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}
