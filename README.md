# Trip Assistant

Responsywna aplikacja PWA — dziennik podróży: notatki i zdjęcia z automatycznym GPS, punkty i ślady GPX na mapie (Leaflet + OpenStreetMap), relacje z wypraw generowane przez AI.

| Katalog | Zawartość |
|---|---|
| `frontend/` | Vue 3 + Vite + TypeScript, Tailwind v4, Pinia, Vue Router, Vitest, Playwright |
| `backend/` | FastAPI (Python ≥ 3.13, uv), pytest, ruff, pyright |
| `docs/` | `PLAN.md` (plan zadań), `web-platform.md` (ściągawka funkcji przeglądarek) |
| `DESIGN.md` | brief, tokeny, nawigacja, architektura — źródło decyzji projektowych |

## Uruchomienie lokalne

Wymagania: Node.js ≥ 24.12, [uv](https://docs.astral.sh/uv/) (Python ≥ 3.13).

```sh
# backend: http://localhost:8000/api/health
cd backend
cp .env.example .env
uv sync
uv run python -m uvicorn app.main:create_app --factory --reload

# frontend: http://localhost:5173
cd frontend
npm install
npm run dev
```

## Kontrole

```sh
cd frontend
npm run check        # format, lint (oxlint, ESLint, Stylelint), typy, siatka 4px, tokeny, struktura, testy
npm run test:e2e     # Playwright na zbudowanej wersji (chromium, firefox, webkit)

cd backend
uv run python -m pytest
uv run python -m ruff check . && uv run python -m pyright
```

CI (GitHub Actions) uruchamia to samo na każdym PR, a dodatkowo `knip` (nieużywany kod).

## Konwencje

- Gałęzie: `feature/<nr>-<slug>`, `fix/<slug>`, `chore/<slug>`, `docs/<slug>` — numer z `docs/PLAN.md`; nigdy commit bezpośrednio do `main`, merge przez PR po Code Review.
- Commity: [Conventional Commits](https://www.conventionalcommits.org/), tryb rozkazujący, zakres = komponent/moduł.
- Sekrety (Supabase, Gemini, JWT) tylko w zmiennych środowiskowych usług; w repozytorium wyłącznie `.env.example`.
- Wszystkie wartości wizualne tylko przez tokeny z `frontend/src/styles/variables.css`.
