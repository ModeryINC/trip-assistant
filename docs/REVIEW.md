# Przegląd kodu (sekcja 15.1)

Przegląd całego kodu `frontend/src` i `backend/app` napisanego przez agenta (`/code-review`, poziom medium), 2026-12-17. Każde ustalenie ma test, który najpierw je odtwarza (na starym kodzie nie przechodzi), a po poprawce przechodzi. Skille `simplify` i `security-review` nie były dostępne w tej sesji; ustalenia bezpieczeństwa z `/code-review` to R8 i R14.

Stan: ☐ do zrobienia · ☑ poprawione · — świadomie zostawione (z powodem)

## Synchronizacja

| # | Stan | Gdzie | Problem | Poprawka |
|---|---|---|---|---|
| R1 | ☑ | `frontend/src/services/sync/queue.ts` | „Synchronizuj” przy kolejce większej niż jedna paczka i operacji bez wyniku (np. `not_found`) wysyła w kółko tę samą paczkę | W jednym przebiegu każda operacja idzie najwyżej raz |
| R2 | ☑ | `queue.ts`, import GPX | Jedna operacja odrzucona przez serwer (422 dla całej paczki) blokuje całą kolejkę na zawsze; import GPX przepuszcza dane, których serwer nie przyjmie (segment z 1 punktem, wysokości poza -500..9000, długie opisy, nazwa ze spacji) | Import sprawdza limity serwera; przy 422 paczka dzielona, zła operacja odkładana z błędem |
| R3 | ☑ | `backend/app/routers/sync.py` | Wyczyszczenie pola wpisu offline (notatka, położenie) nie dociera do serwera: `exclude_none=True` pomija `null` | Pola wpisu zapisywane w całości |
| R4 | ☑ | `backend/app/routers/sync.py` | Usunięcie z urządzenia, które było offline, wygrywa z nowszą edycją (łamie „ostatni zapis wygrywa”) | Usunięcie starsze niż rekord jest pomijane |
| R5 | ☑ | `frontend/src/stores/sync.ts` | Gdy serwer nie wstanie w 2 minuty, kolejka nie próbuje sama ponownie | Ponowienie z odstępem po nieudanym budzeniu |

## Backend

| # | Stan | Gdzie | Problem | Poprawka |
|---|---|---|---|---|
| R6 | ☑ | `routers/reports.py` | Dwa równoczesne żądania relacji zużywają ten sam żeton AI (wyścig odczyt–zapis) | Zapis warunkowy: tylko gdy kubełek się nie zmienił od odczytu, inaczej odczyt od nowa (poziom zależy od czasu, więc zwykłe `- 1` nie wystarcza) |
| R7 | ☑ | `routers/reports.py` | Ponowne generowanie podmienia tekst relacji oznaczonej jako gotowa i od razu publikuje go na stronie udostępnionej | Wygenerowana treść wraca do szkicu |
| R8 | ☑ / — | `ratelimit.py` | Limit logowań liczony tylko po e-mailu: każdy może zablokować cudze konto; słownik rośnie bez końca | Pamięć: zapytanie o adres niczego nie zapisuje, przeterminowane wpisy znikają, najwyżej 10 000 adresów. Klucz zostaje po e-mailu: IP za proxy Render pochodzi z nagłówka, który klient może podać (`--forwarded-allow-ips '*'`), więc limit po IP dałoby się obejść i zgadywać hasło bez końca. Blokada adresu na 15 minut to mniejsze zło |
| R9 | ☑ | `routers/photos.py`, `routers/community.py` | Wysyłanie zdjęcia/awatara blokuje pętlę zdarzeń (synchroniczny klient i baza w `async def`) — całe API stoi | Praca blokująca w puli wątków |
| R10 | ☑ | `services/tracks.py`, `services/conditions.py` | Zadania w tle (wysokości, pogoda) nadpisują nowszą zmianę wynikiem dla starych danych | Zapis tylko, gdy rekord się nie zmienił |
| R11 | ☑ | `services/conditions.py` | Pamięć podręczna pogody (kratka ~1 km) oddaje wysokość terenu innego punktu, zapisywaną jako wysokość wpisu | Pogoda w pamięci po kratce ~1 km, wysokość osobno po dokładnym punkcie (~1 m) |
| R12 | ☑ | `routers/trips.py` | PATCH z `null` w polu wymaganym (tytuł, tagi) kończy się 500 zamiast 422 | Schemat odrzuca `null` |
| R13 | ☑ | `routers/trips.py` | Przeniesienie wpisu przez REST zostawia pogodę i wysokość starego miejsca | Jak w sync: czyści pogodę i planuje uzupełnienie |
| R14 | ☑ | `routers/community.py` | Strona udostępniona pokazuje wysokość terenu dokładnego miejsca, mimo zaokrąglenia położenia do ~1 km | `elevation_m` pomijane na stronie udostępnionej |

## Frontend

| # | Stan | Gdzie | Problem | Poprawka |
|---|---|---|---|---|
| R15 | ☑ | `frontend/src/api/client.ts` | Odświeżenie sesji rozpoczęte przed zalogowaniem może wylogować świeżo zalogowanego użytkownika | Odświeżenie przypisane do sesji, w której ruszyło |
| R16 | ☑ | `frontend/src/services/sync/queue.ts` | Znalezione przy R1: zmiana zapisana pod koniec trwającej synchronizacji czekała na następny wyzwalacz (wywołanie `flush` dołączało do kończącego się przebiegu) | Wywołanie w trakcie przebiegu zamawia jeszcze jeden po nim |
| R17 | ☑ | `frontend/e2e/map.spec.ts` | Niestabilny test: mierzył mapę, zanim leniwy widok się wyrenderował (1 na 8 przebiegów) | Czeka na widoczność mapy |

## Dług techniczny (15.2, 15.3)

- **knip**: bez nieużywanych plików, eksportów i zależności (frontend). Backend: każda zależność używana (uvicorn, psycopg, python-multipart i email-validator pośrednio).
- **Duplikaty** (`jscpd`, ≥10 linii): 0 w `frontend/src` i `backend/app`.
- **Pokrycie** (cel ≥ 80% logiki): frontend `stores`, `services`, `composables` — 93% linii, 80% gałęzi; backend `app` — 96%. Najsłabsze miejsca: `services/report/photos.ts` i `useReportExport.ts` (canvas i pobieranie: tylko w przeglądarce, pokrywa je e2e `report.spec.ts`), `app/openapi.py` (skrypt CLI; sam kontrakt sprawdza test). `stores/community.ts` dostał testy jednostkowe.
