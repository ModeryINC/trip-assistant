# Trip Assistant — design

Dokument źródłowy dla każdej decyzji wizualnej i UX. Wartości są konkretne; komponent ma się dać zbudować wyłącznie z tego pliku. Zmiany po akceptacji → §10 Changelog.

## 1. Brief

Z wywiadu (2026-12-16). Źródło: **U** = odpowiedź użytkownika, **U✓** = zaakceptowana rekomendacja.

| Pole | Wartość | Źródło |
|---|---|---|
| Cel | PWA — dziennik podróży: notatki i zdjęcia z automatycznym GPS, punkty i ślady GPX na mapie, relacje z wypraw generowane przez AI | U |
| Odbiorcy / urządzenia / języki | Turyści; najpierw smartfon w terenie (słońce, jedna ręka, słaby zasięg), desktop do przeglądania i edycji; interfejs PL + EN (vue-i18n) | U |
| Główna akcja (akcent) | Jedna na widok: dashboard → „Nowa wyprawa”, widok wyprawy → „Dodaj wpis”, relacja → „Generuj relację” | U / U✓ |
| Typ / zakres | Aplikacja webowa (PWA). MVP: auth, wyprawy, notatki GPS, mapa. Potem: GPX + profil wysokości, AI, analityka, eksport HTML | U✓ |
| Treści | Brak gotowych; wszystko demo jako `[PLACEHOLDER]` (logo, ikona PWA, teksty prawne, przykładowe wyprawy) | U✓ |
| Społeczność | Widoczność wyprawy: prywatna / link / publiczna; feed „Odkrywaj”, profile, polubienia. Bez komentarzy i obserwowania. Obcy widzą miejsca zaokrąglone do ok. 1 km i bez śladów GPX; awatar ze zdjęcia; polubienia tylko po zalogowaniu; „Odkrywaj” i udostępnione wyprawy bez logowania (U✓ 2026-12-18) | U✓ |
| Diagnostyka | Strona stanu: health backendu, wersja, GPS, online/offline, kolejka sync, uprawnienia, zajętość IndexedDB | U✓ |
| Offline | Offline-first: zapis do IndexedDB, kolejka synchronizacji, licznik niezsynchronizowanych | U✓ |
| Frontend | Vue 3 + Vite + TypeScript + Pinia + Vue Router + vite-plugin-pwa + vue-i18n; npm | U✓ |
| Styling | Tailwind v4, konfiguracja w CSS (`@theme`) mapująca tokeny z `variables.css` | U✓ |
| Backend | FastAPI + SQLAlchemy; Postgres i Storage w Supabase; własne JWT (access w pamięci, refresh w httpOnly cookie) | U |
| AI | Gemini (klucz Google AI Studio) wywoływany wyłącznie z backendu; nazwa modelu w konfiguracji | U |
| Pogoda / wysokość | Open-Meteo przez backend, uzupełniane po synchronizacji, z pamięcią podręczną (warunki sprawdzone 2026-12-17: bezpłatnie do użytku niekomercyjnego, dane CC BY 4.0, limit 10 000 zapytań dziennie). Przy pogodzie we wpisie widoczny podpis „Dane pogodowe: Open-Meteo.com (CC BY 4.0)” z linkiem | U✓ |
| Zdjęcia | Kompresowane na urządzeniu do WebP ok. 2 MB (JPEG, gdy przeglądarka nie zapisze WebP), bez limitu liczby; EXIF usuwany | U✓ |
| Mapa | `/map`: wpisy wszystkich wypraw z filtrem wyprawy; w wyprawie mapa obok osi czasu (telefon: niższa, nad nią). Bliskie pinezki łączą się w kółko z liczbą (własna siatka). Kafelki tylko z cache HTTP przeglądarki: polityka OSM zabrania użycia offline tile.openstreetmap.org (mapa offline: inny dostawca, PLAN 9.6). Korekta pozycji: mapa przesuwana pod stałym celownikiem albo wpisane współrzędne | U✓ |
| Nowy wpis | „+” otwiera arkusz dla trwającej wyprawy; bez niej arkusz najpierw pyta o wyprawę albo proponuje nową. Na szerokim ekranie arkusz wpisu otwiera się na środku | U✓ |
| GPX | Import i eksport pliku; trasa na mapie + profil wysokościowy; bez nagrywania na żywo. Wiele śladów na wyprawę; zapis uproszczony (≤ 2000 punktów, dystans i przewyższenia z całego pliku, próg szumu 3 m); waypointy z pliku stają się wpisami; brakujące wysokości uzupełnia backend z Open-Meteo (U✓ 2026-12-17) | U✓ |
| Relacja / eksport | Szkic AI (z widocznym postępem) → edycja → eksport jednego samodzielnego pliku HTML (zdjęcia base64, trasa jako statyczny SVG) | U |
| Mapa | Leaflet + kafelki OpenStreetMap | U |
| Hosting | Frontend: GitHub Pages; backend: Render (free tier usypia — „obudzić” przed demo); baza i zdjęcia: Supabase (RLS bez polityk na tabelach). Różne witryny: ciasteczko refresh `SameSite=None; Secure; Partitioned`, w Safari/trybie prywatnym możliwe ponowne logowanie po przeładowaniu (decyzja 2026-12-17; wspólna domena do rozważenia). Kroki: docs/DEPLOY.md | U✓ |
| Testy / CI | Vitest + Testing Library + axe, Playwright (chromium/firefox/webkit), pytest, GitHub Actions | U✓ |
| Styl (konkretnie) | Subtelny papier (organic + editorial): sage jako tło, jasne „kartki” na treść, delikatne ziarno papieru tylko na dużych powierzchniach, cienkie linie jak w notesie, szeryfowe nagłówki | U✓ |
| Nastrój / ruch | Ciepły, spokojny, naturalny / subtelny | U / U✓ |
| Motywy | Jasny + ciemny wg systemu; przełącznik 3-stanowy (System/Jasny/Ciemny) w Ustawieniach | U✓ |
| Fonty | Fraunces (nagłówki) + Source Sans 3 (tekst), self-hosted (licencja OFL i polskie znaki do potwierdzenia w fazie 3) | U✓ |
| Ikony / grafika | Lucide outline 1.75px; zdjęcia użytkownika; puste stany: prosty szkic kompasu/mapy | U✓ |
| Inspiracje | Brak — tylko opis nastroju | U✓ |
| Przeglądarki / wydajność | Baseline (aktualne Chrome, Safari z iOS, Firefox); LCP < 2.5 s na 4G, początkowy JS ≤ 200 KB gzip, mapa/wykres/AI ładowane leniwie | U✓ |
| Analityka | Statystyki podróży użytkownika (dystans, przewyższenia, liczba wypraw/wpisów, aktywność w czasie) — bez śledzenia | U✓ |
| Kluczowe przepływy | Nowa wyprawa → wpisy w terenie (offline) → import GPX → zakończenie wyprawy → relacja AI → eksport / udostępnienie | U |
| Peak-end | Szczyt: ekran „Wyprawa zakończona” ze statystykami i trasą; koniec: gotowa relacja + eksport/udostępnienie | U✓ |
| Zeigarnik | Autozapis szkiców wpisów; licznik niezsynchronizowanych; postęp relacji AI, do której można wrócić | U✓ |
| Prawne | Polityka prywatności (treść `[PLACEHOLDER]`), bez banera cookies (tylko niezbędne cookie refresh) | U |

## 2. Wizja

Trip Assistant wygląda jak dobrze używany notes podróżnika położony na mchu: spokojne, ciepłe papierowe tło (szałwia zostaje w zaznaczeniach i podświetleniach), a na nim jaśniejsze kartki, na których leżą to, co ważne — zdjęcia, notatki, mapa. Pierwsze, co widać, to treść użytkownika, nie interfejs: duże zdjęcia, szeryfowy tytuł wyprawy, cienka linia trasy w leśnej zieleni i miedziana pinezka. Ciemna zieleń lasu otacza całość jak okładka (nawigacja, panel boczny), a miedź pojawia się oszczędnie — tylko tam, gdzie jest jedna najważniejsza czynność. Ruch jest cichy: kartka wsuwa się z lekkim sprężystym dociśnięciem, pinezka miękko „siada” na mapie. Unikamy: skeuomorficznych taśm, stempli i rozdartych krawędzi, gradientów, cieni „na pokaz”, zatłoczonych dashboardów i więcej niż jednego miedzianego elementu na ekranie.

## 3. Tokeny

### Kolor

Paleta bazowa (od użytkownika): sage `#c2c5a0`, forest-900 `#1a3d1a`, forest-600 `#2e6b3d`, copper `#b37646`, bark `#4a1a0a`.
Pochodne (dodane dla kontrastu WCAG, zaakceptowane): paper `#f5f0e3`, paper-2 `#ebe3cf`, forest-700 `#235230`, copper-700 `#8a5530`, bark-muted `#6b4636`.

Wszystkie kolory w CSS przez `light-dark()`; surowe wartości trzymane osobno (`--sage`, `--forest-900`…). Kontrast liczony wg WCAG 2.x.

| Token | Jasny | Ciemny | Użycie | Kontrast (jasny / ciemny) |
|---|---|---|---|---|
| `--color-bg` | `#ebe3cf` paper-2 | `#0f2410` | tło strony (zamienione z sage na prośbę użytkownika, 2026-12-17) | – |
| `--color-surface` | `#f5f0e3` paper | `#17331a` | karty, arkusze, formularze | – |
| `--color-surface-2` | `#c2c5a0` sage | `#1f4022` | hover kart, zaznaczone opcje, skeletony, pola tylko-do-odczytu | – |
| `--color-text` | `#4a1a0a` bark | `#e9e2cf` | tekst | 12.79 na surface · 8.17 na bg / 10.65 na surface |
| `--color-text-muted` | `#6b4636` | `#c7bea6` | metadane, podpisy | 7.22 na surface · 4.61 na bg / 7.44 |
| `--color-border` | `#8a7a5c` | `#6b8a66` | obramowania pól i elementów funkcjonalnych | 3.68 na surface / ≥3 |
| `--color-hairline` | bark 16% (`color-mix`) | paper 16% | linie notesu, separatory (dekoracyjne) | – |
| `--color-link` | `#235230` forest-700 | `#9cc79a` | linki w tekście | 7.95 na surface · 5.08 na bg / 7.25 |
| `--color-secondary` | `#2e6b3d` forest-600 | `#9cc79a` | tagi, ikony aktywne, hover, przyciski drugorzędne | 5.62 na surface / 7.25 |
| `--color-route` | `#2e6b3d` | `#2e6b3d` | trasy na mapie (kafelki OSM zawsze jasne) | ≥3 na kafelkach (sprawdzić w fazie 4) |
| `--color-chart` | `#2f7d3f` | `#5fb365` | jedna seria danych na wykresach analityki (14.1); leśna zieleń marki nie przeszła progu nasycenia walidatora `dataviz` | przechodzi walidator `dataviz` na jasnym i ciemnym tle |
| `--color-accent` | `#8a5530` copper-700 | `#d49a68` | **tylko** tło głównego CTA danego widoku | 5.39 na surface / 5.65 |
| `--color-on-accent` | `#ffffff` | `#4a1a0a` | tekst na CTA | 6.14 / 5.97 |
| `--color-highlight` | `#b37646` copper | `#d49a68` | pinezki, wyróżnienie aktywnego punktu (zawsze z obwódką 2px `--color-surface`) | 3.30 na surface (element graficzny ≥3) |
| `--color-nav-bg` | `#1a3d1a` forest-900 | `#0a1a0b` | sidebar, dolny pasek, stopka | – |
| `--color-nav-text` | `#f5f0e3` | `#e9e2cf` | tekst nawigacji | 10.69 / ≥12 |
| `--color-nav-muted` | `#c2c5a0` | `#a9b08f` | nieaktywne pozycje nawigacji | 6.83 / ≥6 |
| `--color-danger` | `#9e2a1c` | `#f0a08f` | błędy, usuwanie | 6.59 / 6.64 |
| `--color-success` | `#2e6b3d` | `#9cc79a` | zsynchronizowano, zapisano | 5.62 / 7.25 |
| `--color-warning` | `#7a5200` | `#e8c170` | offline, niezsynchronizowane | ≥4.5 (zweryfikuje podgląd) |
| `--color-focus` | `#235230` | `#e8c170` | obrys `:focus-visible` (2px + offset 4px) | ≥3 na każdym tle |

Reguły: tekst nigdy bezpośrednio w kolorze `copper` (#b37646) na jasnym tle; linki w treści na `surface` lub `bg` zawsze `--color-link` z podkreśleniem; `accent-color` dla checkboxów = `--color-secondary`.

### Typografia

- **Display**: `"Fraunces", "Iowan Old Style", "Palatino Linotype", Georgia, serif` — nagłówki h1–h3, tytuły wypraw; wagi 600 (h1/h2), 500 (h3); opsz auto.
- **Tekst/UI**: `"Source Sans 3", system-ui, "Segoe UI", Roboto, sans-serif` — wagi 400, 600.
- Ładowanie: self-hosted WOFF2, subset latin + latin-ext (PL), `font-display: swap`, preload tylko Source Sans 3 400 i Fraunces 600, `font-size-adjust: from-font`.
- Skala (rozmiar/interlinia w px, interlinie na siatce 4px):

| Token | Rozmiar / linia | Użycie |
|---|---|---|
| `--text-xs` | 12 / 16 | etykiety dolnego paska, znaczniki czasu |
| `--text-sm` | 14 / 20 | metadane, podpisy, tagi |
| `--text-md` | 16 / 24 | tekst, pola, przyciski |
| `--text-lg` | 18 / 28 | lead, treść notatki |
| `--text-xl` | 20 / 28 | tytuł karty, h3 |
| `--text-2xl` | 24 / 32 | h2 |
| `--text-3xl` | 32 / 40 | h1 mobile |
| `--text-4xl` | 40 / 48 | h1 desktop (≥ 64rem) |

Letter-spacing: nagłówki `-0.01em`, tekst 0, etykiety wersalikami (rzadko) `0.04em`. `text-wrap: balance` w nagłówkach. Maks. szerokość tekstu 68ch.

### Odstępy (siatka 4px)

`--space-1: 4px · --space-2: 8px · --space-3: 12px · --space-4: 16px · --space-5: 20px · --space-6: 24px · --space-8: 32px · --space-10: 40px · --space-12: 48px · --space-16: 64px · --space-20: 80px · --space-24: 96px · --space-32: 128px`

Bliskość: wewnątrz grupy 8, między elementami listy 16, między grupami 24–32, między sekcjami 48 (mobile) / 64 (desktop). Margines strony: 16 (mobile), 32 (tablet), 48 (desktop).

### Promienie

`--radius-sm: 4px · --radius-md: 8px · --radius-lg: 12px · --radius-xl: 16px · --radius-2xl: 20px · --radius-3xl: 24px · --radius-full: 9999px`

Papier ma lekko zaokrąglone rogi — bez „pigułek” poza chipami/tagami i awatarami.
Reguła zagnieżdżenia: **outer = inner + padding**. Przykłady:
- Karta wyprawy: padding 16, zdjęcie i przyciski w stopce 8 → karta 24 (`--radius-3xl`). (Było: zdjęcie 4 → 20; zmienione w 4.1, bo przycisk w rogu karty łamał regułę.)
- Arkusz (bottom sheet): padding 16, karta w środku 8 → arkusz 24 (`--radius-3xl`, tylko górne rogi).
- Przycisk: 8 (`--radius-md`); pole tekstowe: 8; tag: full.
W CSS zawsze `--radius-outer: calc(var(--radius-inner) + var(--pad))`.

### Efekty

- `--shadow-paper`: `0 1px 0 color-mix(in oklch, var(--bark) 12%, transparent), 0 4px 12px -4px color-mix(in oklch, var(--bark) 20%, transparent)` — karta leżąca na stole; w ciemnym motywie cień zastępuje obramowanie `--color-hairline`.
- `--shadow-sheet`: `0 -8px 24px -8px color-mix(in oklch, #000 30%, transparent)`.
- Ziarno papieru: SVG `feTurbulence` jako `background-image` na `body` i dużych powierzchniach, `--grain-opacity: 0.08` + `mix-blend-mode: multiply` (działa w obu motywach; uwaga: `light-dark()` przyjmuje tylko kolory, nie liczby); nigdy pod drobnym tekstem w kartach. Treść czytelna bez niego.
- Linie notesu: `--color-hairline` 1px co 24px (opcjonalnie w tle długiej notatki).
- Bez gradientów i rozmyć.

### Ruch

Wygenerowane `scripts/spring-easing.mjs`:

```css
--ease-spring-subtle: linear(0, 0.0148 2.5%, 0.0539 5%, 0.1104 7.5%, 0.1783 10%, 0.2531 12.5%, 0.3308 15%, 0.4087 17.5%, 0.4845 20%, 0.5565 22.5%, 0.6236 25%, 0.6851 27.5%, 0.7406 30%, 0.79 32.5%, 0.8334 35%, 0.871 37.5%, 0.9031 40%, 0.9302 42.5%, 0.9527 45%, 0.9711 47.5%, 0.9858 50%, 0.9974 52.5%, 1.0063 55%, 1.0128 57.5%, 1.0174 60%, 1.0203 62.5%, 1.022 65%, 1.0227 67.5%, 1.0225 70%, 1.0218 72.5%, 1.0206 75%, 1.0191 77.5%, 1.0174 80%, 1.0157 82.5%, 1.0139 85%, 1.0122 87.5%, 1.0105 90%, 1.009 92.5%, 1.0075 95%, 1.0062 97.5%, 1);
--duration-spring-subtle: 380ms; /* overshoot 2.3%, bez antycypacji — mikrointerakcje */
--ease-spring: linear(0, -0.0027 2.5%, -0.01 5%, -0.02 7.5%, -0.03 10%, -0.0373 12.5%, -0.04 15%, -0.009 17.5%, 0.0704 20%, 0.1802 22.5%, 0.3056 25%, 0.4353 27.5%, 0.5606 30%, 0.6757 32.5%, 0.7769 35%, 0.8625 37.5%, 0.9319 40%, 0.9857 42.5%, 1.0253 45%, 1.0524 47.5%, 1.069 50%, 1.077 52.5%, 1.0784 55%, 1.075 57.5%, 1.0683 60%, 1.0596 62.5%, 1.05 65%, 1.0402 67.5%, 1.0309 70%, 1.0225 72.5%, 1.0151 75%, 1.0089 77.5%, 1.004 80%, 1.0002 82.5%, 0.9975 85%, 0.9957 87.5%, 0.9946 90%, 0.9941 92.5%, 0.9941 95%, 0.9944 97.5%, 1);
--duration-spring: 600ms; /* overshoot 7.8%, antycypacja 4% — arkusze, pinezka, ekran podsumowania */
--ease-exit: cubic-bezier(0.4, 0, 1, 1);
--duration-exit: 240ms;  /* wyjścia ~70% wejścia, bez overshootu */
--duration-press: 120ms; /* :active scale 0.97 */
--duration-fade: 160ms;
```

Zastosowanie: przyciski/karty/ikony → subtle; arkusz, pinezka „siada” (translate -8px → 0), ekran „Wyprawa zakończona” → spring. Animujemy tylko `transform`/`opacity`. Przejścia tras: View Transitions (fade 160ms + wspólny element: okładka i tytuł wyprawy). `prefers-reduced-motion: reduce` → brak ruchu, tylko fade ≤ 160ms.

### Breakpointy i układ

- Mobile `< 48rem` (768px): jedna kolumna, dolny pasek 64px + `env(safe-area-inset-bottom)`.
- Tablet `48–64rem`: dwie kolumny kart, nadal dolny pasek.
- Desktop `≥ 64rem` (1024px): sidebar 256px (`--sidebar-width`), treść max 1120px, mapa może zajmować prawą połowę widoku wyprawy.
- Komponenty reagują na `@container` (karty: poziomo ≥ 30rem), strona na `@media`.
- `--bottom-bar-height: 64px`, `--header-height: 56px`, `--touch-target: 48px` (min. 44).

## 4. Nawigacja i mobile

**Desktop (≥ 64rem)**: lewy sidebar `--color-nav-bg`, stały. Logo `[PLACEHOLDER]` u góry, potem: Wyprawy, Mapa, Odkrywaj, Analityka; na dole: Profil, Diagnostyka, Ustawienia, Wyloguj. Aktywna pozycja: `--color-nav-text` + wskaźnik 4px po lewej w `--color-nav-muted`, `aria-current="page"` (nie miedź). Główne CTA widoku jest w nagłówku treści, nie w sidebarze.

**Mobile (< 64rem)**: dolny pasek `--color-nav-bg`, 5 pozycji:

| # | Etykieta (PL / EN) | Ikona Lucide | Trasa / akcja |
|---|---|---|---|
| 1 | Wyprawy / Trips | `book-open` | `/trips` |
| 2 | Mapa / Map | `map` | `/map` |
| 3 | Wpis / Entry | `plus` (w okręgu 48px) | otwiera arkusz nowego wpisu dla aktywnej wyprawy; bez aktywnej → wybór wyprawy |
| 4 | Odkrywaj / Explore | `compass` | `/explore` |
| 5 | Więcej / More | `menu` ↔ `x` (morph) | dolna szuflada |

Środkowy „+” ma tło `--color-accent` tylko w widoku wyprawy (tam jest CTA „Dodaj wpis”); na dashboardzie, gdzie akcentem jest „Nowa wyprawa”, „+” ma tło `--color-secondary`. Szuflada „Więcej”: Profil, Analityka, Diagnostyka, Ustawienia (motyw, język), Polityka prywatności, Wyloguj.

**Arkusze i gesty** (każdy gest ma alternatywę przyciskiem):
- Nowy wpis → bottom sheet (`<dialog>` + scroll-snap), uchwyt u góry, swipe w dół zamyka; przycisk „Zamknij”; niezapisane zmiany → szkic zapisywany automatycznie, bez blokowania zamknięcia.
- Szczegóły punktu na mapie → bottom sheet (peek ~40% wysokości, rozciągany do pełnego); mapa nad nim widoczna.
- Galeria zdjęć → pełny ekran `<dialog>`, scroll-snap swipe + przyciski poprzednie/następne, licznik „3 / 12”.
- Desktop: te same treści jako panel boczny (szczegóły punktu) i modal (nowy wpis, galeria).
- Bez pull-to-refresh (przycisk „Synchronizuj” w stanie sync).
- Safe area: dolny pasek i arkusze dodają `env(safe-area-inset-bottom)`; `viewport-fit=cover`.

## 5. Architektura

- Style: `src/styles/variables.css` (wszystkie tokeny), `src/styles/index.css` (`@layer` order, reset, typografia, focus, reduced motion, `.visually-hidden`, skip link). Tailwind v4 `@theme` odwołuje się do tych zmiennych — w komponentach tylko klasy mapujące tokeny lub `var(--…)`.
- Struktura frontendu: `src/components/` (prymitywy), `src/features/<obszar>/` (auth, trips, entries, map, gpx, ai, explore, analytics, diagnostics), `src/views/`, `src/stores/`, `src/services/` (api, db/IndexedDB, sync, geo), `src/i18n/`. Jeden komponent na plik, test obok.
- Backend: `backend/app/` (routers, models, schemas, services: auth, storage, ai, weather), `backend/tests/`.

| Kontekst / store (Pinia) | Dane i akcje | Używany przez | Utrwalany? |
|---|---|---|---|
| `auth` | użytkownik, access token, login/logout/refresh | router guards, api, profil | refresh w httpOnly cookie |
| `trips` | lista, aktywna wyprawa, CRUD, widoczność | dashboard, wyprawa, mapa, dolny pasek („+”) | IndexedDB |
| `entries` | wpisy, szkice, CRUD | oś czasu, mapa, arkusz wpisu | IndexedDB |
| `sync` | online/offline, kolejka, licznik, `syncNow()` | nagłówek, diagnostyka, toasty | IndexedDB (kolejka) |
| `preferences` | motyw, język, jednostki | ustawienia, i18n | localStorage |
| `toasts` | komunikaty | cała aplikacja | nie |

Synchronizacja offline (6.1–6.2): każde konto ma na urządzeniu własną bazę IndexedDB (`trip-assistant-<id>`). Zmiany trafiają do kolejki w formacie operacji `POST /sync`; na rekord czeka najwyżej jedna zmiana (nowsza zastępuje starszą w tym samym miejscu kolejki, więc wyprawa zawsze idzie przed swoimi wpisami). **Konflikty: ostatni zapis wygrywa** — serwer porównuje `updated_at` z urządzenia; starsza zmiana dostaje `skipped` i też jest uznana za załatwioną. Nieudana wysyłka czeka coraz dłużej (2 s, 4 s, 8 s… ±50 %, najwyżej 5 min). Wysyłka: przy starcie, po zdarzeniu `online` i przyciskiem „Synchronizuj”.

Lazy loading: Leaflet i mapa, wykres profilu wysokości, parser GPX, edytor relacji AI, galeria, eksport HTML, widoki Analityka/Diagnostyka — dynamiczny `import()` ze stanem ładowania i błędu. LCP: okładka aktywnej wyprawy na dashboardzie (`fetchpriority="high"`), reszta zdjęć `loading="lazy"` + wymiary.

Okładka wyprawy jest automatyczna: pierwsze zdjęcie z jej wpisów; do tego czasu szkic mapy-placeholder (`src/assets/trip-cover.svg`, jasny i ciemny wariant w samym SVG). Formularz wyprawy nie ma uploadu okładki. Szybkie statystyki dashboardu: wyprawy, wpisy, dni w terenie, zdjęcia (kilometry dołączą, gdy będą ślady GPX). Synchronizacja wyprawy niesie też `status` i `visibility`, więc zakończenie i zmiana widoczności działają offline.

## 6. Prawa UX

| Prawo | Reguła w Trip Assistant |
|---|---|
| Fitts | Cele ≥ 48px na mobile (min. 44); „+ Wpis” w strefie kciuka; główne CTA pełnej szerokości w arkuszach |
| Hick | Dolny pasek 5 pozycji; formularz wpisu: tylko tytuł + treść + zdjęcia widoczne, reszta (tagi, korekta GPS) zwinięta |
| Jakob | Znane wzorce: dolny pasek, bottom sheet, pinezki Leaflet, swipe w galerii |
| Miller | Grupy po ≤ 7: statystyki dashboardu 4, tagi sugerowane ≤ 7 |
| Von Restorff | Miedź = jedno CTA na widok (Nowa wyprawa / Dodaj wpis / Generuj relację); pinezki copper to treść, nie akcja |
| Bliskość | 8 wewnątrz grupy, 24–32 między grupami; metadane wpisu (czas · miejsce · pogoda) w jednej linii |
| Tesler | GPS, czas, pogoda, wysokość uzupełniane automatycznie; użytkownik tylko pisze i robi zdjęcia |
| Zeigarnik | Autozapis szkiców, licznik niezsynchronizowanych, „Kontynuuj wyprawę” na dashboardzie, postęp relacji |
| Estetyka-użyteczność | Papierowy, spokojny styl buduje zaufanie, ale nigdy kosztem kontrastu i czytelności |
| Peak-end | Szczyt: „Wyprawa zakończona” (statystyki, trasa rysowana z ease-spring); koniec: gotowa relacja + eksport/udostępnij |

## 7. Komponenty

Kolejność budowy: prymitywy → złożone → sekcje → widoki.

1. **Prymitywy**: Button (primary=accent / secondary / ghost / danger × sm 40 / md 48; stany hover, active, focus-visible, disabled, loading), IconButton, Link, Input, Textarea (field-sizing), Select, Checkbox/Switch, Tag/Chip, Avatar, Badge (sync), Spinner/Skeleton, Toast (popover), VisuallyHidden.
2. **Złożone**: Card (wyprawa, wpis), Dialog, BottomSheet, Drawer („Więcej”), Menu (popover), Tabs, EmptyState (szkic kompasu), ErrorState, FormField (label, hint nad polem, błąd po interakcji).
3. **Sekcje**: AppShell (sidebar / bottom bar), PageHeader (h1 + CTA), TripList, Timeline, EntryForm, MapView (Leaflet, lazy), PointSheet, PhotoGallery, ElevationProfile (lazy), StatsGrid, SyncStatus, ThemeLanguageSettings.
4. **Widoki**: Logowanie/Rejestracja, Dashboard, Wyprawa (oś czasu + mapa), Mapa globalna, Nowa/edycja wyprawy, Wpis, Wyprawa zakończona, Relacja AI, Odkrywaj, Profil (własny/publiczny), Analityka, Diagnostyka, Ustawienia, Polityka prywatności, 404/offline.

## 8. Ikony

Lucide (`@lucide/vue`, tree-shaking), outline, stroke 1.75, rozmiary 16 / 20 / 24 (dolny pasek 24, w tekście 16/20). Ikony dekoracyjne `aria-hidden`, przyciski z ikoną mają etykietę tekstową lub `aria-label`. Morph: `menu` ↔ `x` (Więcej), `plus` ↔ `check` (zapis wpisu), `cloud-off` → `cloud` (sync), `sun` ↔ `moon` (ustawienia motywu).

## 9. Zależności

| Pakiet | Cel | Kryteria | Odrzucone alternatywy | Data |
|---|---|---|---|---|
| vue, vue-router, pinia, vue-i18n | rdzeń SPA | wybór użytkownika | – | 2026-12-16 |
| tailwindcss v4 | utility CSS z tokenami | wybór użytkownika | – | 2026-12-16 |
| leaflet 1.9.4 (+ @types/leaflet) | mapa OSM | wybór użytkownika; BSD-2-Clause; osobny leniwy plik (45 kB gz); 2.0 wciąż beta | – | 2026-12-17 |
| klastrowanie pinezek | grupy bliskich wpisów | własne (siatka w pikselach, ~30 linii), decyzja użytkownika | leaflet.markercluster (~40 kB, style i dostępność do nadpisania) | 2026-12-17 |
| @fontsource-variable/fraunces, @fontsource/source-sans-3 | fonty self-hosted | OFL-1.1, aktywnie utrzymywane, WOFF2 z latin-ext | ręczne pobranie (więcej pracy, brak aktualizacji) | 2026-12-16 |
| eslint-plugin-vuejs-accessibility, stylelint(+config-standard, postcss-html), prettier-plugin-tailwindcss, knip | jakość kodu | utrzymywane, zgodne z ESLint 10 / Stylelint 18 | – | 2026-12-16 |
| @testing-library/vue, @testing-library/jest-dom, axe-core, @axe-core/playwright | testy | utrzymywane | vitest-axe (ostatnie wydanie 2025-01) | 2026-12-16 |
| pyright (backend) | typy Python strict | działa na Node, nie blokowany przez App Control | mypy (natywny runtime librt zablokowany lokalnie) | 2026-12-16 |
| vite-plugin-pwa 2 (dev) | service worker (generateSW) + manifest (6.4) | MIT, wspiera Vite 8, aktualizowany 2026-10; workbox trafia tylko do `sw.js` (precache 34 pliki, ~554 KiB), w paczce aplikacji jest tylko rejestracja | własny SW (ręczna lista plików z hashami do utrzymania) | 2026-12-16 |
| rollup → @rollup/wasm-node 4.71.1 (override) | bundlowanie `sw.js` przez workbox-build | ten sam rollup w WebAssembly; natywny moduł rollupa blokuje lokalnie Windows App Control; Vite 8 sam używa rolldown, więc dotyczy to tylko SW | – | 2026-12-16 |
| @lucide/vue | ikony | przyjęte (3.1): oficjalny pakiet Vue, tree-shaking, ISC, aktywnie rozwijany; lucide-vue-next przestarzały | – | – |
| idb 8 | warstwa IndexedDB (6.1) | ISC, bez zależności, ~1,5 kB gzip w paczce (pomiar esbuild), typowany schemat `DBSchema`, migracje w `upgrade(oldVersion)`, aktualizowany 2026-10 | Dexie 4 (~33 kB gzip dla tego samego użycia, więcej niż potrzebujemy); własny wrapper (więcej kodu do utrzymania niż 1,5 kB biblioteki) | 2026-12-16 |
| fake-indexeddb 6 (dev) | IndexedDB w Vitest | Apache-2.0, utrzymywany (2026-12) | – | 2026-12-16 |
| wykres profilu, parser GPX | GPX | do oceny w fazie 4 (najpierw własny SVG / DOMParser) | – | – |
| fastapi, uvicorn, pydantic-settings | backend | wybór użytkownika | – | 2026-12-16 |
| sqlalchemy 2.1, alembic, psycopg 3 (binary) | baza danych | standard dla FastAPI, migracje na SQLite i Postgres | SQLModel (warstwa nad tym samym, mniej kontroli) | 2026-12-16 |
| pyjwt, argon2-cffi, email-validator | auth | utrzymywane, małe, bez frameworka auth | python-jose (nieutrzymywany), passlib (porzucony) | 2026-12-16 |
| httpx2, python-multipart | REST Supabase Storage, upload | httpx2 to następca httpx zalecany przez Starlette | SDK supabase (ciężki, niepotrzebny dla 3 wywołań) | 2026-12-16 |
| SDK Gemini | relacje AI | do oceny w sekcji 13 | – | – |

## 10. Changelog

- 2026-12-16 — wersja początkowa po wywiadzie.
- 2026-12-16 — fokus: `outline-offset` 4px (siatka 4px); ziarno papieru: liczbowy token krycia + `multiply`; zależności narzędziowe w §9.
- 2026-12-17 — sekcja 13: relacja AI (ekran „Wyprawa zakończona”, edytor, eksport jednego pliku HTML; nazwy pobieranych plików w ASCII).
- 2026-12-17 — sekcja 14: analityka (kafelki, wykres kolumnowy obsługiwany klawiaturą, lista dystansów; tabele jako alternatywa), token `--color-chart`; diagnostyka (wersje, połączenie, uprawnienia, miejsce, „Wyczyść dane lokalne”); ustawienie jednostek (metryczne / imperialne).
- 2026-12-19 — sekcja 15: przegląd kodu (`docs/REVIEW.md`); bez zmian wizualnych poza komunikatem „Serwer nie przyjął jednej ze zmian…”, gdy serwer odrzuci zmianę jako błędną.
