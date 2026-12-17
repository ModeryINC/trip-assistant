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
  bio?: string | null;
}

/** Trips and entries the demo account already has on the server (another device wrote them). */
export interface Seed {
  trips: { client_id: string; title: string; status?: string }[];
  entries: {
    client_id: string;
    trip_client_id: string;
    title: string;
    lat: number | null;
    lng: number | null;
    taken_at: string;
  }[];
}

function fakeBackend(signedIn: boolean, seed: Seed | null) {
  const accounts = new Map<string, Account>([
    [DEMO.email, { email: DEMO.email, password: DEMO.password, display_name: DEMO.name }],
  ]);
  let current: Account | null = signedIn ? accounts.get(DEMO.email)! : null;

  const user = (a: Account) => ({
    id: `id-${a.email}`,
    email: a.email,
    display_name: a.display_name,
    bio: a.bio ?? null,
    avatar_url: null,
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
  type Operation = {
    op: string;
    client_id: string;
    trip_client_id?: string;
    updated_at: string;
    data?: object;
  };
  // Entries by client id (with the trip's server id) and the photos uploaded to them.
  const entries = new Map<string, Record<string, unknown>>();
  const tracks = new Map<string, Record<string, unknown>>();
  const photos = new Map<string, string>(); // photo id → entry server id
  for (const trip of seed?.trips ?? []) {
    const at = '2026-07-01T08:00:00Z';
    tripsOf(accounts.get(DEMO.email)!).set(trip.client_id, {
      status: 'active',
      visibility: 'private',
      description: null,
      start_date: '2026-07-01',
      end_date: null,
      ...trip,
      id: `srv-${trip.client_id}`,
      created_at: at,
      updated_at: at,
    });
  }
  for (const entry of seed?.entries ?? []) {
    entries.set(entry.client_id, {
      body: null,
      tags: [],
      accuracy: 12,
      altitude: null,
      place_name: null,
      weather: null,
      ...entry,
      id: `srv-${entry.client_id}`,
      trip_id: `srv-${entry.trip_client_id}`,
      created_at: entry.taken_at,
      updated_at: entry.taken_at,
    });
  }
  const apply = (a: Account, { op, client_id, trip_client_id, updated_at, data }: Operation) => {
    const mine = tripsOf(a);
    const id = `srv-${client_id}`;
    if (op === 'delete_trip') mine.delete(client_id);
    if (op === 'upsert_trip') {
      // like the backend: a shared trip gets a link token, a private one loses it
      const shared = (data as { visibility?: string }).visibility !== 'private';
      const share_token = shared
        ? ((mine.get(client_id)?.share_token as string) ?? `tok-${client_id}`)
        : null;
      mine.set(client_id, {
        ...data,
        id,
        client_id,
        share_token,
        updated_at,
        created_at: updated_at,
      });
    }
    if (op === 'delete_entry') entries.delete(client_id);
    if (op === 'delete_track') tracks.delete(client_id);
    if (op === 'upsert_track') {
      const trip = `srv-${trip_client_id}`;
      const created_at = updated_at;
      tracks.set(client_id, {
        elevation_filled: false,
        created_at,
        ...data,
        id,
        trip_id: trip,
        client_id,
        updated_at,
      });
    }
    if (op === 'upsert_entry') {
      const trip = `srv-${trip_client_id}`; // the app sends it beside the data
      entries.set(client_id, { weather: null, ...data, id, trip_id: trip, client_id, updated_at });
    }
    return id;
  };

  // Section 12: shared trips are found by their token across accounts; likes by trip.
  const likes = new Map<string, Set<string>>();
  // AI stories by trip server id, and the demo account's quota (section 13)
  const reports = new Map<string, Record<string, unknown>>();
  let aiTokens = 12;
  const quota = () => ({
    tokens: aiTokens,
    capacity: 12,
    next_token_in: aiTokens < 12 ? 7200 : null,
  });
  type Found = { owner: Account; trip: Record<string, unknown> };
  const everyTrip = (): Found[] =>
    [...accounts.values()].flatMap((owner) =>
      [...tripsOf(owner).values()].map((trip) => ({ owner, trip })),
    );
  const shared = (token: string) =>
    everyTrip().find(({ trip }) => trip.share_token === token && trip.visibility !== 'private');
  const liked = (trip: Record<string, unknown>) =>
    Boolean(current && likes.get(trip.id as string)?.has(current.email));
  const card = ({ owner, trip }: Found) => ({
    share_token: trip.share_token,
    title: trip.title,
    description: trip.description ?? null,
    start_date: trip.start_date ?? null,
    end_date: trip.end_date ?? null,
    status: trip.status,
    author: { id: user(owner).id, display_name: owner.display_name, avatar_url: null },
    entry_count: [...entries.values()].filter((entry) => entry.trip_id === trip.id).length,
    cover_url: null,
    likes: likes.get(trip.id as string)?.size ?? 0,
    updated_at: trip.updated_at,
  });

  return async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const json = request.headers()['content-type']?.includes('json');
    const body = (json ? request.postDataJSON() : null) as Record<string, string> | null;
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
        return reply(200, {
          status: 'ok',
          version: '0.1.0',
          commit: 'e2e1234',
          checks: { database: 'ok', storage: 'configured' },
        });
      case 'POST /sync':
        if (!current) return reply(401, { detail: 'invalid_token' });
        return reply(200, {
          results: (operations as Operation[]).map((operation) => ({
            client_id: operation.client_id,
            status: 'applied',
            id: apply(current!, operation),
          })),
        });
      case 'GET /trips': {
        if (!current) return reply(401, { detail: 'invalid_token' });
        const items = [...tripsOf(current).values()];
        return reply(200, { items, total: items.length });
      }
      case `POST ${path.match(/^\/entries\/[^/]+\/photos$/)?.[0]}`: {
        if (!current) return reply(401, { detail: 'invalid_token' });
        const id = `photo-${photos.size + 1}`;
        photos.set(id, path.split('/')[2]!);
        return reply(201, { id });
      }
      case `GET ${path.match(/^\/trips\/[^/]+$/)?.[0]}`: {
        if (!current) return reply(401, { detail: 'invalid_token' });
        const found = [...tripsOf(current).values()].find((trip) => trip.id === path.split('/')[2]);
        return found ? reply(200, found) : reply(404, { detail: 'not_found' });
      }
      case `GET ${path.match(/^\/trips\/[^/]+\/entries$/)?.[0]}`: {
        const trip = path.split('/')[2];
        const items = [...entries.values()].filter((entry) => entry.trip_id === trip);
        return reply(200, { items, total: items.length });
      }
      case `GET ${path.match(/^\/trips\/[^/]+\/tracks$/)?.[0]}`: {
        const trip = path.split('/')[2];
        const items = [...tracks.values()].filter((track) => track.trip_id === trip);
        return reply(200, { items, total: items.length });
      }
      case 'PATCH /me': {
        if (!current) return reply(401, { detail: 'invalid_token' });
        Object.assign(current, body);
        return reply(200, user(current));
      }
      case `GET ${path.match(/^\/shared\/[^/]+$/)?.[0]}`: {
        const found = shared(path.split('/')[2]!);
        if (!found) return reply(404, { detail: 'not_found' });
        const items = [...entries.values()]
          .filter((entry) => entry.trip_id === found.trip.id)
          .map(({ lat, lng, ...entry }) => ({
            ...entry,
            lat: lat === null ? null : Math.round((lat as number) * 100) / 100,
            lng: lng === null ? null : Math.round((lng as number) * 100) / 100,
            photos: [],
          }));
        return reply(200, { ...card(found), liked: liked(found.trip), entries: items });
      }
      case `PUT ${path.match(/^\/shared\/[^/]+\/like$/)?.[0]}`:
      case `DELETE ${path.match(/^\/shared\/[^/]+\/like$/)?.[0]}`: {
        if (!current) return reply(401, { detail: 'invalid_token' });
        const found = shared(path.split('/')[2]!);
        if (!found) return reply(404, { detail: 'not_found' });
        const who = likes.get(found.trip.id as string) ?? new Set<string>();
        likes.set(found.trip.id as string, who);
        if (request.method() === 'PUT') who.add(current.email);
        else who.delete(current.email);
        return reply(200, { likes: who.size, liked: who.has(current.email) });
      }
      case 'GET /discover': {
        const items = everyTrip()
          .filter(({ trip }) => trip.visibility === 'public')
          .map(card);
        return reply(200, { items, total: items.length });
      }
      case `GET ${path.match(/^\/users\/[^/]+$/)?.[0]}`: {
        const wanted = decodeURIComponent(path.split('/')[2]!);
        const owner = [...accounts.values()].find((a) => user(a).id === wanted);
        if (!owner) return reply(404, { detail: 'not_found' });
        const mineOnly = everyTrip().filter(
          (found) => found.owner === owner && found.trip.visibility === 'public',
        );
        const { id, display_name, bio } = user(owner);
        return reply(200, { id, display_name, bio, avatar_url: null, trips: mineOnly.map(card) });
      }
      case 'GET /ai/quota':
        return reply(200, quota());
      case `GET ${path.match(/^\/trips\/[^/]+\/report$/)?.[0]}`: {
        const found = reports.get(path.split('/')[2]!);
        return found ? reply(200, found) : reply(404, { detail: 'not_found' });
      }
      case `PUT ${path.match(/^\/trips\/[^/]+\/report$/)?.[0]}`: {
        const saved = { model: 'fake', ...body, updated_at: new Date().toISOString() };
        reports.set(path.split('/')[2]!, saved);
        return reply(200, saved);
      }
      case `POST ${path.match(/^\/trips\/[^/]+\/report$/)?.[0]}`: {
        if (!current) return reply(401, { detail: 'invalid_token' });
        if (!aiTokens) return reply(429, { detail: 'ai_quota' });
        aiTokens -= 1;
        const trip = [...tripsOf(current).values()].find((t) => t.id === path.split('/')[2]);
        const written = {
          title: `${trip?.title as string}: mgła i słońce`,
          sections: [
            { heading: 'Początek', body: 'Wyszliśmy o świcie.\n\nNa grani wiało.' },
            { heading: 'Szczyt', body: 'Tarnica w chmurach.' },
          ],
          status: 'draft',
          model: 'fake',
          updated_at: new Date().toISOString(),
        };
        reports.set(path.split('/')[2]!, written);
        return reply(200, { report: written, quota: quota() });
      }
      case 'GET /me':
        return current ? reply(200, user(current)) : reply(401, { detail: 'invalid_token' });
      default:
        return reply(404, { detail: 'not_found' });
    }
  };
}

/** A 1×1 sage PNG standing in for every OpenStreetMap tile: no real tile server in tests. */
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4dmQjAAXfAmd30xqTAAAAAElFTkSuQmCC',
  'base64',
);

export const test = base.extend<{ signedIn: boolean; seed: Seed | null }>({
  signedIn: [true, { option: true }],
  seed: [null, { option: true }],
  // On the context: every tab shares one backend, as they would share the refresh cookie.
  context: async ({ context, signedIn, seed }, use) => {
    await context.route('**/api/**', fakeBackend(signedIn, seed));
    await context.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({
        body: TILE,
        contentType: 'image/png',
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    );
    await use(context);
  },
});

export { expect };
