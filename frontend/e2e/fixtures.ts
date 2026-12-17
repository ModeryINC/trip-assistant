import { expect, test as base, type Route } from '@playwright/test';

/**
 * A tiny in-memory stand-in for the FastAPI auth and sync endpoints, so the e2e suite runs on the
 * static build alone. Tests that need no account use `test.use({ signedIn: false })`.
 */
export const DEMO = { email: 'ala@example.test', password: 'dlugie-haslo-1', name: 'Ala' };

interface Account {
  email: string;
  password: string;
  display_name: string;
}

function fakeBackend(signedIn: boolean) {
  const accounts = new Map<string, Account>([
    [DEMO.email, { email: DEMO.email, password: DEMO.password, display_name: DEMO.name }],
  ]);
  let current: Account | null = signedIn ? accounts.get(DEMO.email)! : null;

  const user = (a: Account) => ({
    id: `id-${a.email}`,
    email: a.email,
    display_name: a.display_name,
    bio: null,
    created_at: '2026-01-01T00:00:00Z',
  });
  const token = (a: Account) => ({
    access_token: `token-${a.email}`,
    token_type: 'bearer',
    expires_in: 900,
    user: user(a),
  });

  // Trips the server holds, per account: what POST /sync applied, listed by GET /trips.
  const trips = new Map<string, Map<string, Record<string, unknown>>>();
  const tripsOf = (a: Account) => trips.get(a.email) ?? trips.set(a.email, new Map()).get(a.email)!;
  type Operation = { op: string; client_id: string; updated_at: string; data?: object };
  const apply = (a: Account, { op, client_id, updated_at, data }: Operation) => {
    const mine = tripsOf(a);
    if (op === 'delete_trip') mine.delete(client_id);
    if (op === 'upsert_trip') {
      const id = (mine.get(client_id)?.id as string | undefined) ?? `srv-${client_id}`;
      mine.set(client_id, { ...data, id, client_id, updated_at, created_at: updated_at });
    }
  };

  return async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const body = request.postDataJSON() as Record<string, string> | null;
    const operations = (body as { operations?: { client_id: string }[] } | null)?.operations;
    const reply = (status: number, json?: unknown) =>
      route.fulfill({ status, json, headers: { 'Access-Control-Allow-Origin': '*' } });

    switch (`${request.method()} ${path}`) {
      case 'POST /auth/refresh':
        return current
          ? reply(200, token(current))
          : reply(401, { detail: 'invalid_refresh_token' });
      case 'POST /auth/login': {
        const account = accounts.get(body!.email!.toLowerCase());
        if (!account || account.password !== body!.password) {
          return reply(401, { detail: 'invalid_credentials' });
        }
        current = account;
        return reply(200, token(account));
      }
      case 'POST /auth/register': {
        const email = body!.email!.toLowerCase();
        if (accounts.has(email)) return reply(409, { detail: 'email_taken' });
        current = { email, password: body!.password!, display_name: body!.display_name! };
        accounts.set(email, current);
        return reply(201, token(current));
      }
      case 'POST /auth/logout':
        current = null;
        return route.fulfill({ status: 204 });
      case 'GET /health':
        return reply(200, { status: 'ok' });
      case 'POST /sync':
        if (!current) return reply(401, { detail: 'invalid_token' });
        for (const operation of operations as Operation[]) apply(current, operation);
        return reply(200, {
          results: operations!.map(({ client_id }) => ({ client_id, status: 'applied' })),
        });
      case 'GET /trips': {
        if (!current) return reply(401, { detail: 'invalid_token' });
        const items = [...tripsOf(current).values()];
        return reply(200, { items, total: items.length });
      }
      case 'GET /me':
        return current ? reply(200, user(current)) : reply(401, { detail: 'invalid_token' });
      default:
        return reply(404, { detail: 'not_found' });
    }
  };
}

export const test = base.extend<{ signedIn: boolean }>({
  signedIn: [true, { option: true }],
  // On the context: every tab shares one backend, as they would share the refresh cookie.
  context: async ({ context, signedIn }, use) => {
    await context.route('**/api/**', fakeBackend(signedIn));
    await use(context);
  },
});

export { expect };
