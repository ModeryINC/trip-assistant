# Wdrożenie (sekcja 10)

Frontend: GitHub Pages, https://moderyinc.github.io/trip-assistant/ (workflow „Deploy frontend” po zielonym CI na `main`).
Backend: Render (blueprint `render.yaml`), baza i zdjęcia: Supabase.

Sekrety wpisujesz wyłącznie w panelach Supabase i Render. Nie trafiają do repozytorium ani do frontendu.

## 1. Supabase (baza + zdjęcia)

1. https://supabase.com → **New project**. Region: **Central EU (Frankfurt)**. Hasło bazy wygeneruj i zapisz w menedżerze haseł.
2. **Project Settings → Data API**: nic nie zmieniaj. Tabele aplikacji mają włączone RLS bez polityk (migracja `row_level_security`), więc publiczny klucz `anon` nie widzi żadnych danych.
3. **Storage → New bucket**: nazwa `photos`, **Public: wyłączone** (prywatny). Backend czyta i zapisuje zdjęcia kluczem serwisowym.
4. Przygotuj do Render (nie wklejaj nigdzie indziej):
   - **Connect → Session pooler** → adres URI (`postgresql://postgres.<ref>:<hasło>@aws-…pooler.supabase.com:5432/postgres`). Render nie ma IPv6, dlatego pooler, a nie „Direct connection”. Wklejasz go bez zmian: backend sam dopisze sterownik `+psycopg`.
   - **Project Settings → API**: *Project URL* oraz klucz **service_role** (tajny).

## 2. Render (backend)

1. https://render.com → **New → Blueprint** → repozytorium `ModeryINC/trip-assistant` → Render czyta `render.yaml`.
2. Render poprosi o wartości oznaczone `sync: false`:
   - `DATABASE_URL`: URI z Session poolera,
   - `SUPABASE_URL`: Project URL,
   - `SUPABASE_SERVICE_KEY`: klucz service_role,
   - `GEMINI_API_KEY`: zostaw puste do sekcji AI.
   `JWT_SECRET` Render generuje sam (losowy). Zmiana tej wartości wyloguje wszystkich.
3. Pierwszy deploy: budowanie (`uv sync`), potem migracje Alembic i start. Health check: `/api/health`.
4. Sprawdź adres usługi (np. `https://trip-assistant-api.onrender.com`). Otwórz `<adres>/api/health`: oczekiwane `"status": "ok"`, `"database": "ok"`, `"storage": "configured"`.
5. Darmowa usługa usypia po ok. 15 minutach bez ruchu. Pierwsze zapytanie budzi ją do ok. minuty; aplikacja pokazuje wtedy „Łączenie z serwerem…” i można dalej pracować.

## 3. GitHub (frontend)

1. **Settings → Secrets and variables → Actions → Variables → New repository variable**: `API_URL` = `<adres Render>/api` (np. `https://trip-assistant-api.onrender.com/api`). To nie sekret, tylko adres. Bez tej zmiennej build używa domyślnego adresu z workflow, a test dymny się nie uruchamia.
2. **Actions → Deploy frontend → Run workflow** (albo poczekaj na następny merge do `main`).
3. Test dymny w tym samym workflow sprawdza: health API, CORS dla `https://moderyinc.github.io` (z ciasteczkami), stronę aplikacji.

## 4. Sesja w Safari (decyzja z 2026-12-17)

Frontend (github.io) i API (onrender.com) to różne witryny, więc ciasteczko odświeżania jest „z innej witryny” (`SameSite=None; Secure; Partitioned`).

- Chrome, Edge, Firefox: sesja trwa po przeładowaniu.
- Przeglądarki blokujące ciasteczka z innych witryn, ale obsługujące ciasteczka partycjonowane (CHIPS): też trwa, bo aplikacja jest zawsze stroną główną.
- Safari / tryb prywatny, jeśli zablokuje i to: po przeładowaniu trzeba zalogować się ponownie. Dane na urządzeniu zostają.

Pełne rozwiązanie: wspólna domena dla aplikacji i API (np. `app.` i `api.` jednej domeny). Do rozważenia później.

## Po wdrożeniu

- Zarejestruj konto na https://moderyinc.github.io/trip-assistant/, dodaj wyprawę i wpis ze zdjęciem, przeładuj stronę i sprawdź, czy sesja trwa.
- Na telefonie: „Dodaj do ekranu głównego”, potem tryb samolotowy: aplikacja, wpisy i pinezki działają offline (kafelki mapy OSM tylko z pamięci przeglądarki, mogą być szare).
