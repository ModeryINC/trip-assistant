# Trip Assistant — plan budowy

Legenda: [ ] do zrobienia · [~] w toku · [x] gotowe (hash commita) · [!] zablokowane (patrz *Problemy*)
Gałęzie: każda sekcja ma własną gałąź `feature/<nr>-<slug>` / `chore/<slug>` (zgodnie z celem 1 projektu); nigdy commit do `main`; merge przez PR po akceptacji użytkownika.
Źródło zakresu: `DESIGN.md`. Ściągawka platformy: `docs/web-platform.md`. Ostatnia aktualizacja: 2026-12-16 (sekcja 5).

Struktura repozytorium: `frontend/` (Vue 3 + Vite + TS), `backend/` (FastAPI), `scripts/` (kontrole webcraft), `docs/`, `.github/workflows/`.

## Mapa celów projektu → sekcje planu

| Cel | Zakres | Sekcje |
|---|---|---|
| 1. Gałęzie feature/*, wczesna integracja backend–frontend, testy, Code Review | fundamenty i pierwszy pionowy przepływ (logowanie → wyprawa) | 1–5 |
| 2. Pierwsze wdrożenie produkcyjne, CI | offline, wyprawy, dziennik, mapa → GitHub Pages + Render | 6–10 |
| 3. Równoległe zaawansowane funkcje, testy jednostkowe i integracyjne | GPX, społeczność, AI, analityka (gałęzie równoległe) | 11–14 |
| 4. Agentic Coding, weryfikacja kodu, dług techniczny | przegląd, uproszczenia, audyt | 15 |
| 5. Odbiór: demo na smartfonach, metryki, ryzyko | finisz, metryki, raport ryzyka | 16 |

## 0. Przygotowanie
- [x] 0.1 Wywiad etapowy, brief potwierdzony: DESIGN.md §1 (08742e7)
- [x] 0.2 Ściągawka platformy: docs/web-platform.md (2de495b)
- [x] 0.3 DESIGN.md + design-preview zaakceptowane (08742e7)
- [x] 0.4 Plan zadań zaakceptowany: docs/PLAN.md (765670c)

## 1. Narzędzia · gałąź `chore/setup`
- [x] 1.1 Szkielet frontendu: `npm create vue@latest` (TS strict, Router, Pinia, Vitest, Playwright, ESLint, Prettier) w `frontend/` (611176f)
  - Gotowe gdy: `npm run dev` działa, `npm run build` przechodzi, `noUnusedLocals`/`noUnusedParameters` włączone
- [x] 1.2 Tailwind v4 (`@tailwindcss/vite`), `@theme` mapujący zmienne z `variables.css`; `prettier-plugin-tailwindcss` (27ca3a7)
  - Biblioteki: tailwindcss v4 (wybór użytkownika); sprawdzić aktualną instalację (`npm view tailwindcss`)
- [x] 1.3 Lintery: ESLint flat (typescript-eslint, eslint-plugin-vue, eslint-plugin-vuejs-accessibility), Stylelint (`assets/stylelint.config.mjs` + postcss-html), Prettier (`assets/.prettierrc.json`), knip jako `check:unused` (27ca3a7)
- [x] 1.4 Skopiować skrypty webcraft do `scripts/`; **naprawić warunek CLI** (`import.meta.url === file://…` nie działa na Windows → `pathToFileURL(process.argv[1]).href`) w check-grid, check-css-vars, check-structure, spring-easing (patrz Problemy #1) (a3940af)
  - Testy: każdy skrypt wypisuje wynik na Windows i Linux (CI)
- [x] 1.5 `frontend/src/styles/variables.css` (wszystkie tokeny z DESIGN.md §3, kolory przez `light-dark()`, liczby bez `light-dark()`) + `index.css` (`@layer`, reset, typografia, `:focus-visible` 2px/4px, reduced motion, `.visually-hidden`, skip link, ziarno papieru, mapowanie `<meta color-scheme>` przez `:has()`) (27ca3a7)
  - Testy: test jednostkowy par kontrastu (≥ 4.5 tekst, ≥ 3 UI) dla obu motywów; `check:vars`, `check:grid` czyste
- [x] 1.6 Fonty self-hosted: Fraunces 500/600 + Source Sans 3 400/600, WOFF2 subset latin + latin-ext; potwierdzić licencję OFL i polskie znaki; preload 2 plików; `font-size-adjust: from-font` (27ca3a7)
  - Gotowe gdy: brak żądań do Google Fonts, „zażółć gęślą jaźń” renderuje się poprawnie
  - [ ] 1.6a Preload 2 plików fontów (powód: Vite hashuje pliki Fontsource; zrobić razem z wydajnością w 16.4)
- [x] 1.7 Testy: Vitest + @testing-library/vue + axe-core (helper `src/test/axe.ts`; vitest-axe porzucony od 2025); Playwright (chromium, firefox, webkit) + @axe-core/playwright; po jednym teście dymnym (27ca3a7)
  - [ ] 1.7a Vitest browser mode (Chromium) dla komponentów z `<dialog>`/popover/View Transitions (powód: jsdom ich nie ma; dodać przy 4.2)
- [x] 1.8 Szkielet backendu w `backend/`: FastAPI, uv, ruff + pyright strict (zamiast mypy — Problemy #6), pytest + httpx2; `GET /api/health` (4cf3e44)
  - Testy: pytest health 200 + CORS, ruff i pyright czyste
- [x] 1.9 Skrypty npm: `format`, `lint`, `typecheck`, `test`, `test:e2e`, `check:grid`, `check:vars`, `check:structure`, `check:unused`, `check:radius`, `check:responsive`, `check`; analogicznie `make check`/skrypt dla backendu (27ca3a7)
- [x] 1.10 CI GitHub Actions: workflow PR (frontend check + knip + build, backend ruff/pyright/pytest, e2e w 3 silnikach) — szybki feedback dla Code Review (5bac658)
  - Gotowe gdy: workflow zielony na PR z gałęzi `chore/setup` — zielony w PR #1 (3d632f5)
- [x] 1.11 `README.md`: uruchomienie lokalne, zmienne środowiskowe (`.env.example` bez sekretów), konwencje gałęzi i commitów (5bac658)

## 2. Rdzeń backendu · gałąź `feature/2-backend-core`
- [x] 2.1 Konfiguracja (pydantic-settings): `DATABASE_URL`, `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CORS_ORIGINS`; brak sekretów w repo (aae0381)
  - Testy: brak wymaganej zmiennej → czytelny błąd startu
- [x] 2.2 SQLAlchemy 2 + Alembic; Postgres w Supabase, SQLite/Postgres w testach; modele: User, Trip (visibility: private/link/public, share_token, status: active/finished), Entry (lat, lng, accuracy, altitude, weather, tags, taken_at, client_id do idempotencji), Photo, GpxTrack, Like, Report (aae0381)
  - Testy: migracje up/down, ograniczenia (FK, unikalne share_token, client_id)
- [x] 2.3 Auth: rejestracja/logowanie e-mail + hasło (argon2), access JWT (15 min) w odpowiedzi, refresh JWT (30 dni) w httpOnly Secure SameSite cookie z rotacją, `/auth/refresh`, `/auth/logout`, `/me` (fdd5a30)
  - Testy: pełny cykl, wygasły/podrobiony token, rotacja refresh, brute-force limit, hasło nigdy w odpowiedzi/logu
  - Uwaga: frontend na GitHub Pages i backend na Render to różne domeny → cookie `SameSite=None; Secure` + CORS z credentials (zweryfikować w 10.x)
  - Limit prób logowania w pamięci procesu (jedna instancja na Render); przy skalowaniu przenieść do bazy
- [x] 2.4 CRUD wypraw i wpisów z autoryzacją właściciela; paginacja; endpoint wsadowy sync (`POST /sync` z listą operacji, idempotentny po `client_id`) (71252ff)
  - Testy integracyjne: cudza wyprawa → 404, powtórzona operacja sync nie duplikuje
- [x] 2.5 Storage zdjęć: upload do Supabase Storage (kompresja/limit rozmiaru po stronie klienta i serwera), podpisane URL-e dla prywatnych, publiczne dla wypraw publicznych (e4ddac4)
  - Testy: walidacja typu MIME/rozmiaru, brak dostępu do cudzych zdjęć (storage mockowany w testach)
  - Zmiana: zawsze podpisane URL-e z prywatnego bucketu (także dla wypraw publicznych) — prościej i bez ryzyka wycieku przy zmianie widoczności; kompresja tylko po stronie klienta (5.x), serwer waliduje typ i rozmiar
- [x] 2.6 Diagnostyka: `GET /api/health` (DB, storage, wersja, commit), logowanie błędów strukturalne (9cdb59d)
- [x] 2.7 Kontrakt API: OpenAPI eksportowany do `frontend/src/services/api/schema.d.ts` (openapi-typescript — do oceny) i sprawdzany w CI (8814774)
  - [ ] 2.7a Typy TS z `openapi.json` dla klienta API (powód: openapi-typescript 7.13 wymaga TypeScript 5; ocenić ponownie przy 5.1)

## 3. Prymitywy UI · gałąź `feature/3-primitives`
Każde zadanie: pętla komponentu (testy najpierw, axe, reduced motion, check:grid/vars/radius, przegląd ruchu, UX, a11y).
- [x] 3.1 Icon (`@lucide/vue`; lucide-vue-next jest przestarzały): dekoracyjna domyślnie, etykieta opcjonalna, rozmiary 16/20/24, stroke 1.75 (1d944fb)
- [x] 3.2 Button: primary (accent) / secondary / ghost / danger × sm 40 / md 48; loading (`aria-busy`), disabled; press 0.97 → spring-subtle (1d944fb)
  - Zmiana: sm ma 44 px (nie 40), żeby każdy cel dotyku miał ≥ 44 px
  - Testy: rola i nazwa, klawiatura, ≥ 44px (md 48), loading blokuje podwójne wysłanie, tokeny ruchu, reduced motion
- [x] 3.3 IconButton + MorphIcon (menu ↔ x, plus ↔ check; `assets/morph-path.ts` lub CSS jak w podglądzie) (307202f)
- [x] 3.4 FormField + Input + Textarea (`field-sizing: content` + fallback) + Select: etykieta, podpowiedź nad polem, błąd po interakcji (`:user-invalid` + `aria-describedby` tylko gdy niepoprawne) (938792a)
  - Platforma: web-platform.md → Forms
- [x] 3.5 Checkbox / Switch (accent-color = secondary; test Safari w obu motywach) (adfb046)
- [x] 3.6 Tag/Chip, Badge (stany sync: zsynchronizowano / czeka / offline), Avatar (d38cd73)
- [x] 3.7 Spinner, Skeleton (967980e)
- [x] 3.8 Toast (popover, `role="status"`/`aria-live`, auto-hide z pauzą na hover/focus) (967980e)
  - Wg modern-web-guidance: `popover="manual"` + region „Powiadomienia”, `ariaNotify()` lub live region od startu, błędy bez auto-ukrywania, fokus przechodzi na następny toast
  - [x] 3.8a Bez toastów, gdy otwarty jest modal (powód: zależy od Dialogu, zrobić w 4.2) (df76631)
- [x] 3.9 Strona `/dev/components` (tylko w dev) z wszystkimi stanami do check:radius i responsive-check (d90ec2c)
- [x] 3.10 Checkpoint: zrzut ekranu prymitywów dla użytkownika (d90ec2c)

## 4. Komponenty złożone · gałąź `feature/4-composites`
- [x] 4.1 Card (wyprawa / wpis): zdjęcie 8 + padding 16 = 24 (zmiana: przycisk w stopce karty ma promień 8, więc karta 20 łamała regułę zagnieżdżenia); `@container` poziomo ≥ 30rem; cała karta klikalna przez jeden link (rozciągnięty `::after`; akcje w stopce nad nim) (eba4355)
- [x] 4.2 Dialog: `<dialog>` + `showModal()`, `aria-labelledby`, autofocus, blokada przewijania przez `overscroll-behavior`, wejście/wyjście `@starting-style` + `allow-discrete` + `overlay` (df76631)
- [x] 4.3 BottomSheet: `<dialog>` + scroll-snap (zamknięty / otwarty — bez „peek”: arkusz ma wysokość treści, więc trzeci przystanek nic nie dodawał), swipe w dół zamyka, przycisk Zamknij, `env(safe-area-inset-bottom)`; na desktopie wariant panelu bocznego (8ac3202, 1fb7026)
  - Pływający panel z marginesem 8 i wszystkimi rogami 24 (narożniki proste przy krawędzi ekranu łamały regułę promieni)
  - Testy: gest dotykowy (Playwright touch) + alternatywa przyciskiem, Esc, fokus wraca do wywołującego, reduced motion
  - Platforma: modern-web-guidance `navigation-drawer` (scroll-snap + IntersectionObserver)
- [x] 4.4 Menu (popover + anchor positioning, `focusgroup` z fallbackiem, jawne role) (e78b199)
  - [ ] 4.4a Szuflada „Więcej” → przeniesiona do 5.3 (to `BottomSheet` z linkami nawigacji, powstaje razem z dolnym paskiem)
- [x] 4.5 Tabs (oś czasu / mapa / zdjęcia w widoku wyprawy na mobile): `focusgroup="tablist"`, wybór idzie za fokusem, panele `hidden=until-found` (3013713, c415bb9)
- [x] 4.6 EmptyState (szkic kompasu SVG `[PLACEHOLDER]`), ErrorState z akcją ponowienia (`role=alert`) (c5b0a3c)
- [x] 4.7 PhotoGallery: pełny ekran, scroll-snap swipe + przyciski, licznik „3 / 12”, lazy zdjęcia; nawigacja skończona (bez zapętlenia), licznik zamiast kropek (101011f)
- [x] 4.8 Checkpoint: zrzuty mobile/desktop dla użytkownika (`docs/screens/composites/`)

## 5. Szkielet aplikacji i logowanie · gałąź `feature/5-shell-auth`
- [x] 5.1 vue-i18n: PL (domyślny) + EN, wykrywanie z `navigator.language`, przełącznik w Ustawieniach, `lang` na `<html>`; formaty dat/liczb przez `Intl` (3dbabb7)
  - Testy: brak brakujących kluczy (test porównujący słowniki)
- [x] 5.2 Store `preferences` + motyw 3-stanowy (System/Jasny/Ciemny) wg modern-web-guidance `dark-mode-toggle` (inline skrypt przy `<meta>`, `storage` event) (8a55e97)
- [x] 5.3 AppShell (+ szuflada „Więcej” z 4.4a): sidebar ≥ 64rem, dolny pasek < 64rem (Wyprawy · Mapa · + Wpis · Odkrywaj · Więcej), jedna lista destynacji, `aria-current`, skip link, safe area (b40a72f)
  - Testy: przełączenie układu na 360 i 1280, klawiatura, cele ≥ 44px; responsive-check
- [x] 5.4 Router: lazy widoki, guardy auth, View Transitions w hooku routera (feature check, fokus na `<h1 tabindex="-1">` po `finished`, wyłączone przy reduced motion); historia: hash lub `404.html` fallback dla GitHub Pages (decyzja w zadaniu) (073181f)
  - Decyzja: historia `createWebHistory` + kopia `index.html` jako `404.html` w buildzie (GitHub Pages serwuje ją dla każdego nieznanego adresu). Guardy auth w 45b514d
- [x] 5.5 Klient API: fetch wrapper, access token w pamięci, automatyczny refresh przy 401 (jedno odświeżenie naraz), typy z 2.7 (45b514d)
  - Testy: równoległe 401 → jeden refresh; wylogowanie przy nieudanym refresh
- [x] 5.6 Widoki Logowanie / Rejestracja (autocomplete `email`, `current-password`, `new-password`), błędy serwera, link do polityki prywatności (82caa2a)
- [x] 5.7 Polityka prywatności (treść `[PLACEHOLDER]`), 404 (20f1893)
- [x] 5.8 E2E: rejestracja → logowanie → pusty dashboard → wylogowanie (backend lokalnie w CI) (fff278c)
  - Zwykłe e2e (3 silniki) używają fałszywego backendu w `page.route` (`e2e/fixtures.ts`); osobny job CI `integration` uruchamia prawdziwy FastAPI + Postgres (`playwright.integration.config.ts`)

## 6. Rdzeń offline · gałąź `feature/6-offline`
- [x] 6.1 Warstwa IndexedDB (ocena: `idb` vs Dexie vs własny cienki wrapper — kryteria: rozmiar, typy, migracje schematu): stores `trips`, `entries`, `photos` (Blob), `drafts`, `queue` (1e24119)
  - Testy: fake-indexeddb w Vitest; migracja wersji schematu
- [x] 6.2 Kolejka synchronizacji: operacje z `client_id`, ponawianie z backoffem, wysyłka przy `online`/starcie/ręcznie, konflikt = ostatni zapis wygrywa (zapisane w DESIGN.md) (df1a51b)
- [x] 6.3 Store `sync` + SyncStatus (licznik niezsynchronizowanych, przycisk „Synchronizuj”, stan offline) (b0b1dd8)
- [x] 6.4 PWA: vite-plugin-pwa (ocena kryteriów), manifest (nazwa, ikony `[PLACEHOLDER]`, `theme_color` forest-900, `display: standalone`), precache shell, runtime cache kafelków OSM z limitem (zgodnie z polityką OSM), strona offline (72d24d7, start offline: fec9aa9)
  - [ ] 6.4a Mapa offline: polityka kafelków OSM zabrania użycia offline tile.openstreetmap.org, więc SW nie cache’uje kafelków (zostaje cache HTTP przeglądarki). Mapa bez sieci wymaga innego dostawcy kafelków lub własnego hostingu — decyzja użytkownika (powód: https://operations.osmfoundation.org/policies/tiles/)
  - [ ] 6.4b Leaflet (sekcja 8): atrybucja „© OpenStreetMap contributors” zawsze widoczna, bez restrykcyjnego Referrer-Policy (wymogi polityki kafelków)
  - [ ] 6.4c Komunikat „Nowa wersja — odśwież” (teraz aktualizacja czeka do zamknięcia wszystkich kart aplikacji)
  - Testy e2e: aplikacja ładuje się offline po pierwszej wizycie
- [x] 6.5 Wybudzanie backendu Render: ping `/health` przy starcie aplikacji, stan „Łączenie z serwerem…” bez blokowania pracy offline (cf1f2d1)
- [x] 6.6 Poprawka dymków: animacja znikania i scrollbar przy pojawianiu się (zgłoszone przez użytkownika) (2f534b5)

## 7. Wyprawy i dashboard · gałąź `feature/7-trips`
- [x] 7.1 Store `trips` (offline-first) + API · f839298, d5ede37
  - 7.1a Sync niesie `status` i `visibility` wyprawy (zakończenie i widoczność działają offline) · f839298
- [x] 7.2 Formularz nowej/edycji wyprawy (nazwa, daty, opis, widoczność); CTA „Nowa wyprawa” = akcent dashboardu · e793a75
  - Okładka automatyczna (decyzja użytkownika): pierwsze zdjęcie z wpisów, do tego czasu ilustracja-placeholder; bez uploadu w formularzu
- [x] 7.3 Dashboard: „Trwa teraz” (Zeigarnik), wszystkie wyprawy, 4 szybkie statystyki (wyprawy, wpisy, dni w terenie, zdjęcia — decyzja użytkownika), pusty stan · 62dc7de
- [x] 7.4 Lista wypraw (filtr: aktywne / zakończone), usuwanie z potwierdzeniem (Dialog, autofocus na Anuluj) · 62dc7de
- [x] 7.5 E2E: utworzenie wyprawy offline → pojawia się na liście → synchronizuje się po powrocie sieci · 81b3472

## 8. Dziennik terenowy · gałąź `feature/8-journal`
- [x] 8.1 Usługa geolokalizacji: `getCurrentPosition` (wysoka dokładność, timeout), dokładność ±m, obsługa odmowy uprawnień, prośba tylko po akcji użytkownika (e5a8183)
- [x] 8.2 Backend: pogoda + wysokość terenu z Open-Meteo, cache, uzupełnianie po sync dla wpisów offline (22e39cc). Warunki sprawdzone 2026-12-17: użytek niekomercyjny, CC BY 4.0, 10 000 zapytań/dzień; podpis przy pogodzie
- [x] 8.3 EntryForm w BottomSheet: tytuł, treść, zdjęcia (aparat `capture` lub galeria, kompresja do WebP ok. 2 MB, bez limitu liczby — decyzja użytkownika), tagi (zwinięte); „+” → trwająca wyprawa, bez niej wybór lub nowa wyprawa (decyzja użytkownika) (c4b0bc2, 6c45a70)
  - Testy: autozapis szkicu (debounce), wznowienie szkicu, walidacja, działanie offline
  - [ ] 8.3a Korekta pozycji pinezką na mapie → 9.3 (reason: wymaga mapy z sekcji 9)
  - [x] 8.3b Na szerokim ekranie arkusz wpisu na środku; komunikaty walidacji wsuwają się, `details` animowane, cały formularz z tagami mieści się na telefonie 390×844 (prośby użytkownika) (e5a2ae8, 133dd2b, 6a6af2c)
- [x] 8.4 Widok wyprawy: oś czasu (grupowanie po dniach), miniatury zdjęć, przejście do wpisu (6a6af2c)
  - [x] 8.4a Karta wyprawy prowadzi do `/trips/:id`; „Edytuj” w menu karty; zapis edycji wraca do wyprawy (6a6af2c)
  - [x] 8.4b Okładka = pierwsze zdjęcie z wpisów wyprawy; LCP okładki „Trwa teraz” z `fetchpriority="high"` (c4b0bc2, 6a6af2c)
  - [ ] 8.4c Statystyka „Kilometry” obok „Zdjęcia”, gdy będą ślady GPX (sekcja 9)
  - [ ] 8.4d Zdjęcia wpisów pobranych z innego urządzenia (adresy z serwera) i ich okładki (reason: pull przenosi wpisy bez plików zdjęć)
- [x] 8.5 Widok wpisu: treść, galeria, metadane (czas · miejsce · wysokość · pogoda z podpisem Open-Meteo), edycja/usuwanie (6a6af2c)
- [x] 8.6 Screen Wake Lock przy dodawaniu wpisu (feature detect) (6c45a70)
- [x] 8.7 E2E: dodanie wpisu z GPS (emulowana geolokalizacja) i zdjęciem → widoczny na osi czasu → zsynchronizowany, zdjęcie wysłane jako WebP (6a6af2c)
- [x] Poza planem: zamiana sage i paper-2 w jasnym motywie (f64d771), uniesienie pozycji dolnego paska przy hover/dotyku (1b242e4) — prośby użytkownika

## 9. Mapa · gałąź `feature/9-map`
- [x] 9.1 MapView (Leaflet ładowany leniwie, kafelki OSM z atrybucją, style Leaflet nadpisane tokenami), kontrolki ≥ 44px, alternatywa listowa dla czytników ekranu (a71bec1)
  - [x] ~~9.1a Kafelki obejrzane online zostają na drogę bez zasięgu~~ wycofane: polityka kafelków OSM zabrania użycia offline tile.openstreetmap.org (zostaje cache HTTP przeglądarki); mapa offline z innym dostawcą: 9.6 (powód: decyzja użytkownika 2026-12-17)
- [ ] 9.6 Mapa offline: dostawca kafelków dopuszczający użycie offline (klucz, limit, atrybucja) — wybór z użytkownikiem
  - [x] 9.1b Ciemny motyw przygasza kafelki OSM (a71bec1)
  - [x] 9.1c Mapa większa (≥ 448px, 70% ekranu; w wyprawie na telefonie 320px), przycisk pełnego ekranu (CSS + Fullscreen API, Escape), szczegóły miejsca bez przewijania, ikona na pinezce: aparat (wpis ze zdjęciem) albo notes (powód: prośba użytkownika 2026-12-17)
- [x] 9.2 Pinezki wpisów (copper z obwódką), klastrowanie przy wielu punktach (własne proste: siatka w pikselach, decyzja użytkownika), animacja „siadania” ease-spring (a71bec1)
- [x] 9.3 PointSheet: szczegóły punktu w BottomSheet (mobile) / panelu (desktop) (a71bec1)
- [x] 9.4 Widok wyprawy na desktopie: oś czasu + mapa obok; mapa globalna `/map` ze wszystkimi wyprawami (z filtrem wyprawy w adresie) (a71bec1)
  - [x] 9.4a Wpisy wyprawy otwartej z adresu pobierane, gdy wyprawa dotrze z serwera; magazyn wpisów podłączony do API (c89267b, a71bec1; powód: wpisy z innych urządzeń nigdy się nie pobierały)
- [x] 9.5 Korekta pozycji wpisu: mapa przesuwana pod stałym celownikiem (decyzja użytkownika zamiast przeciągania pinezki) + alternatywa: pola współrzędnych (a71bec1)
- [x] 9.6 E2E: kliknięcie pinezki otwiera arkusz z właściwym wpisem; klawiatura dociera do punktów (a71bec1)

## 10. Pierwsze wdrożenie · gałąź `chore/deploy`
- [~] 10.1 Supabase: projekt, baza, bucket zdjęć, polityki; migracje Alembic na produkcji (sekrety tylko w panelach usług — wykonuje użytkownik; instrukcja w docs/DEPLOY.md)
  - [x] 10.1a RLS bez polityk na wszystkich tabelach: REST API Supabase (klucz anon) nie widzi danych (powód: Supabase publikuje schemat public)
  - [x] 10.1b Adres bazy wklejany z panelu (`postgresql://`) działa z psycopg 3
- [x] 10.2 Render: `render.yaml` (natywny Python + uv, migracje przy starcie), zmienne środowiskowe, health check
  - [x] 10.2a Decyzja użytkownika (2026-12-17): zostaje GitHub Pages; ciasteczko dostaje `Partitioned` (CHIPS); w Safari/trybie prywatnym możliwe ponowne logowanie po przeładowaniu. Ciasteczko refresh przy wdrożeniu (powód: review PR #5): GitHub Pages i Render to różne witryny, więc ciasteczko jest „third-party” i przeglądarki blokujące takie ciasteczka (Safari, tryby prywatne) zgubią sesję po przeładowaniu. Decyzja z użytkownikiem: wspólna domena dla frontendu i API (np. `app.` i `api.` jednej domeny — ciasteczko first-party) albo inny projekt sesji
  - [x] 10.2b `CORS_ORIGINS` backendu = dokładny origin frontendu na produkcji (opisane w `.env.example`); test dymny logowania po wdrożeniu
- [x] 10.3 GitHub Pages: workflow deploy z `main`, `base` Vite, fallback SPA, `VITE_API_URL`
- [ ] 10.4 Cross-origin: CORS + cookie refresh `SameSite=None; Secure` działa między domenami (Safari iOS!) — jeśli nie, plan B (refresh token w pamięci + krótka sesja) z decyzją użytkownika
- [x] 10.5 CI: e2e w 3 silnikach na PR, deploy po merge; smoke test produkcji (health + CORS z ciasteczkami + strona; logowanie sprawdza użytkownik po wdrożeniu)
- [ ] 10.6 Release v0.1 (MVP) — tag, notatki wydania; demo na telefonie

## 11. GPX i profil wysokości · gałąź `feature/11-gpx`
- Decyzje użytkownika (2026-12-17): wiele śladów na wyprawę; zapis uproszczonego śladu (≤ 2000 punktów, statystyki z całego pliku); waypointy z pliku stają się wpisami; brakujące wysokości uzupełnia backend z Open-Meteo
- [x] 11.1 Parser GPX (`DOMParser`, bez biblioteki) — na stronie, nie w Web Workerze (Worker nie ma DOMParser; problem #23); uproszczenie Douglas-Peucker do 2000 punktów (4979b95)
  - Testy: pliki przykładowe (trk, rte, wpt, bez wysokości, uszkodzony)
- [x] 11.2 Import GPX do wyprawy (frontend + backend), trasa forest-600 na mapie, dystans i przewyższenia (0268f03, 0d0f9ac, bff505e)
  - [x] 11.2a Synchronizacja śladów (upsert_track / delete_track), żądania do ok. 1 MB; wysokości z Open-Meteo w tle po synchronizacji (0268f03, 0d0f9ac)
- [x] 11.3 ElevationProfile: własny SVG (lazy), kursor zsynchronizowany z mapą (natywny suwak range: klawiatura, dotyk, najechanie myszą), opis tekstowy dla czytników ekranu (bff505e)
- [x] 11.4 Eksport GPX wyprawy (trasa + wpisy jako waypointy), budowany na urządzeniu, działa offline

## 12. Społeczność · gałąź `feature/12-community`
- Decyzje użytkownika (2026-12-18): obcy widzą pozycje wpisów zaokrąglone do ok. 1 km (0,01°), bez wysokości, dokładności i śladów GPX; profil z imieniem, opisem i awatarem ze zdjęcia; polubienia tylko dla zalogowanych; „Odkrywaj” i udostępnione wyprawy bez logowania (tylko odczyt)
- [x] 12.1 Widoczność wyprawy (prywatna / link / publiczna) + link udostępniania (Web Share z fallbackiem: kopiowanie do schowka); link pobierany z serwera, gdy wyprawa już tam jest (56e755f, fa85c90)
- [x] 12.2 Publiczny widok wyprawy dla niezalogowanych (tylko odczyt) pod /t/{token} — nigdy po id
- [x] 12.3 Odkrywaj: feed publicznych wypraw (paginacja „Pokaż więcej”), karta z autorem
- [x] 12.4 Profile (własny/publiczny): awatar (kompresja do 512 px), opis, wyprawy publiczne
- [x] 12.5 Polubienia (optymistyczne UI z wycofaniem, idempotentne API)
- [x] 12.6 Testy integracyjne uprawnień: prywatne nigdy w feedzie, na profilu, po starym linku ani po id

## 13. Asystent AI i eksport · gałąź `feature/13-ai-report`
- [x] 13.1 Ekran „Wyprawa zakończona” (peak-end): statystyki, trasa rysowana ease-spring, CTA „Generuj relację”
- [x] 13.2 Backend: abstrakcja dostawcy AI + Gemini (`GEMINI_MODEL` w konfiguracji; SDK zweryfikować `pip index`/dokumentacja), prompt z wpisów i statystyk, język PL/EN, limit wywołań na użytkownika (kubełek 12, +1 co 2 h), streaming postępu → zamiast strumienia stan „Piszę relację…” (odpowiedź Gemini przychodzi w całości, JSON)
  - Testy: dostawca mockowany, limit, błąd dostawcy → czytelny komunikat
- [x] 13.3 Widok relacji: postęp generowania, edytor szkicu (autozapis, wznowienie — Zeigarnik), regeneracja sekcji
- [x] 13.4 Eksport jednego pliku HTML: zdjęcia base64 (zmniejszone), trasa jako statyczny SVG, style inline, bez zewnętrznych zasobów; pobranie przez `download`
  - Testy: plik otwiera się offline, waliduje się, rozmiar w rozsądnym limicie

## 14. Analityka i diagnostyka · gałąź `feature/14-analytics`
- [x] 14.1 Analityka: dystans, przewyższenia, liczba wypraw/wpisów, aktywność w czasie (własne SVG; dataviz wg skilla `dataviz`), tabela jako alternatywa
  - Kolor serii `--color-chart` (#2f7d3f / #5fb365): leśna zieleń marki #2e6b3d nie przeszła progu nasycenia walidatora `dataviz`; obie wersje przechodzą na jasnym i ciemnym tle
  - Wykres kolumnowy obsługiwany klawiaturą (`role="slider"`, strzałki, Home/End), tabele w `<details>`
- [x] 14.2 Diagnostyka: wersja frontu i backendu, health, online/offline, kolejka sync, uprawnienia (Permissions API), zajętość (`navigator.storage.estimate()`), przycisk „Wyczyść dane lokalne” z potwierdzeniem
  - Backend bierze commit z `RENDER_GIT_COMMIT`, gdy brak `COMMIT_SHA` (na Render pokazywał „dev”); front wersję, commit i datę builda z Vite `define`
  - Czyszczenie usuwa bazę IndexedDB konta i pobiera dane od nowa; inne karty zamykają bazę i przeładowują się
- [x] 14.3 Ustawienia: motyw, język, jednostki (metryczne/imperialne: dystans, wysokość, temperatura, wiatr)

## 15. Agentic Coding i dług techniczny · gałąź `chore/debt`
- [x] 15.1 Przegląd kodu wygenerowanego przez agenta: `/code-review`, `simplify`, `security-review`; lista ustaleń w `docs/REVIEW.md`
  - 15 ustaleń z `/code-review` (synchronizacja, wyścigi, limity, prywatność) poprawionych z testami; `simplify` i `security-review` niedostępne w tej sesji
- [x] 15.2 knip / nieużywany kod, duplikaty, zależności do usunięcia — czysto (knip, jscpd 0 klonów, każda zależność backendu używana)
- [x] 15.3 Pokrycie testami: cel ≥ 80% logiki (stores, services, backend services); brakujące testy integracyjne — frontend 93% linii, backend 96%
- [x] 15.4 Aktualizacja DESIGN.md (changelog) i web-platform.md

## 16. Finisz i odbiór · gałąź `chore/finish`
- [ ] 16.1 `npm run check` + backend check + e2e (chromium, firefox, webkit) zielone
- [ ] 16.2 check:radius i responsive-check (360–1440, jasny/ciemny) na każdym widoku, zrzuty przejrzane, axe 0 naruszeń, ręczny przegląd a11y (klawiatura, VoiceOver/TalkBack)
- [ ] 16.3 `scripts/audit.mjs` czysty
- [ ] 16.4 Lighthouse / Core Web Vitals na produkcji (LCP < 2.5 s 4G, CLS < 0.1, INP < 200 ms, JS początkowy ≤ 200 KB gzip)
- [ ] 16.5 Test na prawdziwych smartfonach (iOS Safari + Android Chrome): instalacja PWA, GPS, aparat, offline w terenie
- [ ] 16.6 `docs/METRICS.md`: metryki projektu (commity, PR, testy, pokrycie, wyniki Lighthouse, czas CI) i `docs/RISKS.md`: rejestr ryzyk (usypianie Render, limity Supabase/Gemini/Open-Meteo, cookie cross-site w Safari, GPS w PWA) z działaniami
- [ ] 16.7 Scenariusz demo na żywo (z wybudzeniem backendu), końcowe zrzuty (desktop, mobile, ciemny)

## Problemy
| # | Data | Zadanie | Problem | Rozwiązanie / nowe zadania |
|---|---|---|---|---|
| 1 | 2026-12-16 | 0.3 | Skrypty webcraft (spring-easing, check-grid, check-css-vars, check-structure) nic nie wypisują na Windows: warunek `import.meta.url === file://${argv[1]}` | Uruchamiane z poprawioną kopią; trwała poprawka w 1.4 |
| 2 | 2026-12-16 | 0.3 | `light-dark()` przyjmuje tylko kolory — krycie ziarna jako `light-dark(0.06, 0.04)` było nieważne | Token liczbowy `--grain-opacity: 0.08` + `mix-blend-mode: multiply`; reguła zapisana w 1.5 |
| 3 | 2026-12-16 | 0.3 | Playwright w piaskownicy: `spawn UNKNOWN` przy uruchamianiu przeglądarki | Kontrole przeglądarkowe uruchamiane poza piaskownicą; w CI bez problemu |
| 4 | 2026-12-16 | 1.3 | Windows App Control blokuje natywne binaria oxc (knip); wariant WASI nie rozwiązuje ścieżek | knip tylko w CI (`npm run check:ci`); lokalny `check` bez knip |
| 5 | 2026-12-16 | 1.7 | Lokalnie Firefox (`spawn UNKNOWN`) i WebKit (brak zależności) z Playwright nie startują — prawdopodobnie App Control | Lokalnie e2e w Chromium; komplet 3 silników w CI (Linux) |
| 6 | 2026-12-16 | 1.8 | App Control blokuje `.exe` w `.venv\\Scripts` i natywny runtime mypy (`librt`); `uv` nie instaluje Pythona do wirtualizowanego `%APPDATA%` | Narzędzia przez `python -m`; pyright zamiast mypy; lokalnie Python 3.15, CI 3.13 |
| 7 | 2026-12-16 | 1.7 | Nakładka Vue DevTools (tylko dev) łamie axe w e2e | E2E na `vite preview` (build produkcyjny) |
| 8 | 2026-12-16 | 1.4 | check-structure porównywał ścieżki z `/` — na Windows nie znajdował variables.css | `basename()`, test w scripts/__tests__/cli.spec.ts |
| 9 | 2026-12-16 | 2.2 | App Control blokuje natywne moduły SQLAlchemy (Cython) i psycopg (libpq) | SQLAlchemy budowany lokalnie bez rozszerzeń C (README backendu); testy lokalnie na SQLite, w CI na Postgres 17 |
| 10 | 2026-12-16 | 2.7 | openapi-typescript 7.13 ma peer `typescript ^5`, projekt używa TS 6 | Kontrakt jako `openapi.json` z testem zgodności; generowanie typów → 2.7a |
| 11 | 2026-12-16 | 4.4 | Chromium 160 przesuwa fokus natywnym `focusgroup`, ale nie wystawia wywnioskowanych ról menu/tablist | Role ustawiane jawnie; fallback klawiatury tam, gdzie brak `focusgroup` (Firefox, Safari) |
| 12 | 2026-12-16 | 4.3 | Arkusz i menu (scroll-snap, anchor positioning) sprawdzone lokalnie tylko w Chromium | Firefox i WebKit w CI przed scaleniem |
| 13 | 2026-12-16 | 5.5 | Review PR #5: przy frontendzie i API na różnych witrynach ciasteczko refresh jest third-party; Safari/ITP i blokady ciasteczek zgubią sesję po przeładowaniu | Do decyzji przy wdrożeniu → 10.2a |
| 14 | 2026-12-17 | 6 | CI: pobranie `postgres:17` z Docker Hub kończyło się „authentication required” | Obraz z mirrora `public.ecr.aws/docker/library/postgres:17` (a9355af) |
| 15 | 2026-12-17 | 4.3 | WebKit: axe sprawdzał menu w trakcie wejścia (@starting-style, półprzezroczyste) → fałszywy kontrast 4.33 | Test czeka, aż `opacity` popovera = 1 (a6edb94) |
| 16 | 2026-12-17 | 8.3 | Arkusz ładowany przy pierwszym otwarciu (już otwarty) nie przygotowywał formularza: brak pozycji i daty | `watch` z `immediate` (6a6af2c) |
| 17 | 2026-12-17 | 8.3 | Wynik GPS w trakcie wjazdu arkusza wydłużał go, a scroll kończył się na starym końcu — przycisk Zapisz 10–20 px pod ekranem | Dociągnięcie po `scrollend` + ResizeObserver (133dd2b) |
| 18 | 2026-12-17 | 8.7 | Fałszywy backend e2e czytał każde body jako JSON — wysyłanie zdjęcia (multipart) przerywało obsługę | JSON tylko przy `content-type: json` (6a6af2c) |
| 20 | 2026-12-17 | 9.4 | Wpis znikał po synchronizacji: pobranie listy wpisów trwało, gdy wpis szedł na serwer — lista była za stara, a wpis miał już id | Kolejka sprawdzana też przed pytaniem serwera (c89267b) |
| 21 | 2026-12-17 | 9.6 | Fałszywy backend e2e czytał `trip_client_id` z `data`, a aplikacja (i prawdziwy backend) trzyma go obok — wpisy lądowały pod złą wyprawą | Czytany z operacji (a71bec1) |
| 22 | 2026-12-17 | 9.1 | Leaflet 1.9 nie reagował na Enter na pinezce (role=button) | Własna obsługa Enter i spacji (a71bec1) |
| 23 | 2026-12-17 | 11.1 | Plan zakładał DOMParser w Web Workerze, a Worker nie ma DOMParser | Parser na stronie, ładowany dopiero z pierwszym plikiem; plik 5 MB to ułamek sekundy, limit 20 MB |
| 24 | 2026-12-18 | 12 | Testy e2e wpisywały tekst, zanim okienko wpisu skończyło się wysuwać na szerokim ekranie: Playwright przewijał pole do widoku, a przyciąganie przewijania zamykało okienko | Testy czekają na koniec wysuwania (jak `sheetOpen` w entries.spec) |
| 19 | 2026-12-17 | 8.3b | CI WebKit: wiersz komunikatu walidacji pojawia się bez wzrostu (przejście `grid-template-rows` nie widoczne); lokalnie WebKit nie startuje (#5) | Komunikat działa, tylko bez animacji; test wzrostu pominięty w WebKit — do sprawdzenia na prawdziwym Safari |
| 25 | 2026-12-17 | 13.4 | Chromium zapisuje pobierany plik z „ł”, „ż” itp. w atrybucie `download` jako „download” (dotyczyło też eksportu GPX) | Nazwy plików w ASCII (`services/download`: „Połoniny” → „Poloniny”), wspólne dla GPX i HTML; test e2e sprawdza nazwę |
| 26 | 2026-12-19 | 15.1 | Przy poprawce pętli w kolejce (R1) wyszedł wyścig: zmiana zapisana pod koniec trwającej synchronizacji nie szła, bo `flush` dołączał do kończącego się przebiegu | Wywołanie w trakcie przebiegu zamawia jeszcze jeden (R16) |
| 27 | 2026-12-19 | 15 | WebKit w CI: po „Użyj tej pozycji” arkusz „Nowy wpis” nie pokazał wpisanej pozycji (3 z 3 prób w jednym przebiegu PR #18, wcześniej sporadycznie w PR #17); w Chromium i Firefoksie nie występuje, lokalnie WebKita nie da się uruchomić | Przyczyna nieustalona: w następnym przebiegu test przeszedł. Test wypisuje teraz zawartość okien dialogowych, gdy pozycji brak, więc kolejne wystąpienie pokaże, czy arkusz się zamknął, czy trzyma inną pozycję |
