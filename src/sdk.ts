import { type Config, TokenTypes, sdkFactory } from '@bizzdesign/sdk-bundle/browser';
import { type Connection, realtimeOf, redirectUrl, regionOf } from './connection';
import { peopleNames, personName } from './people';

const env = import.meta.env;

/**
 * The developer's .env as a connection (VITE_UNIFY_GRAPHQL_URL and the Cognito
 * values), so local development needs no form. A hosted build has no .env and
 * starts from the connection screen.
 */
export function builtInConnection(): Connection | undefined {
  if (!env.VITE_UNIFY_GRAPHQL_URL || !env.VITE_COGNITO_DOMAIN || !env.VITE_COGNITO_USER_POOL_ID || !env.VITE_COGNITO_CLIENT_ID) return undefined;
  const graphqlUrl = env.VITE_UNIFY_GRAPHQL_URL;
  return {
    id: 'env',
    name: `${new URL(graphqlUrl).hostname.split('.')[0]!.replace(/-api$/, '')} (.env)`,
    graphqlUrl,
    cognitoDomain: env.VITE_COGNITO_DOMAIN,
    userPoolId: env.VITE_COGNITO_USER_POOL_ID,
    clientId: env.VITE_COGNITO_CLIENT_ID,
    builtIn: true,
  };
}

/** Where Cognito sends people back after signing in: this page, under GitHub Pages' path when there is one. */
export const callbackUrl = () => redirectUrl(globalThis.location.origin, import.meta.env.BASE_URL);

function buildConfig(c: Connection): Config {
  return {
    graphqlEndpoint: c.graphqlUrl,
    graphqlRealtimeEndpoint: realtimeOf(c.graphqlUrl),
    authentication: {
      type: 'cognito-user',
      cognito: {
        region: regionOf(c.userPoolId),
        endpoint: c.cognitoDomain,
        callbackUrl: callbackUrl(),
        userPoolId: c.userPoolId,
        clientId: c.clientId,
      },
    },
    useTokenType: TokenTypes.ACCESS_TOKEN,
    logSettings: { minimumLogLevel: 'warn' },
    queryBatching: { enabled: false },
  } as Config;
}

export type Sdk = ReturnType<typeof sdkFactory>;
export type Kg = ReturnType<Sdk['knowledgeGraphClient']>;

export interface SignedIn {
  kg: Kg;
  /** Who is signed in, for the header. */
  me?: string;
  /** People with an account in this environment, for the "real people as owners" option. */
  people(): Promise<string[]>;
}

let sdk: Sdk | undefined;

/** The one SDK instance for this page's connection, signed in. Redirects to the tenant's sign-in page when there is no session. */
export async function connect(c: Connection): Promise<SignedIn> {
  sdk ??= sdkFactory(buildConfig(c));
  const s = sdk;
  await s.ensureAuthenticated();
  let me: string | undefined;
  try {
    const user = await s.authClient.getAuthenticatedUser();
    me = personName(user) || user.email;
  } catch {
    // Only the header misses it.
  }
  return { kg: s.knowledgeGraphClient('BDCore'), me, people: () => searchPeople(c.graphqlUrl, () => s.authTokenProvider.getAccessToken()) };
}

/**
 * Everyone with an account here, as "First Last". The SDK has no user lookup,
 * so this is the one raw GraphQL call: `searchUsers`, which every role may run
 * (unlike `users`, which needs a system administrator), with the SDK's token.
 * System accounts (the Unify service user, imports) are left out.
 */
async function searchPeople(graphqlUrl: string, token: () => Promise<string>): Promise<string[]> {
  const query = 'query People($where: SearchUser!) { searchUsers(where: $where) { firstName lastName email origin } }';
  const response = await fetch(graphqlUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${await token()}` },
    body: JSON.stringify({ query, variables: { where: { page: { offset: 0, limit: 500 } } } }),
  });
  if (!response.ok) throw new Error(`Couldn’t list people (HTTP ${response.status}).`);
  const body = (await response.json()) as {
    data?: { searchUsers?: { firstName?: string; lastName?: string; email?: string; origin?: string }[] };
    errors?: { message: string }[];
  };
  if (body.errors?.length) throw new Error(body.errors[0]!.message);
  return peopleNames(body.data?.searchUsers ?? []);
}

/**
 * Forgets this browser's sign-in for a connection: the tokens the SDK keeps in
 * localStorage under the client ID. The tenant's own sign-in session may still
 * let the next sign-in through without a password; signing out in Unify ends that.
 */
export function signOutHere(clientId: string): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`CognitoIdentityServiceProvider.${clientId}.`) || key === 'amplify-signin-with-hostedUI') localStorage.removeItem(key);
    }
  } catch {
    // Blocked storage held nothing to forget.
  }
}


export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
