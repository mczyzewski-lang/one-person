# Shorts Studio — plan (M0)

Stan: **do akceptacji**. Na tym etapie nic nie zostało zmienione w kodzie ani w bazie; ten plik to jedyny efekt M0.

## 1. Co jest dziś w projekcie

| Obszar | Stan faktyczny |
|---|---|
| Front + backend | Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, next-intl (EN/ES/DE/PL/FR). Jedna aplikacja, bez osobnego backendu. |
| Baza | Postgres przez `pg` (Railway), lokalnie PGlite. Bez ORM. Tabele tworzone przy starcie w `src/lib/server/db.ts`. Dane użytkownika to jeden dokument JSONB na konto (`app_workspaces`). |
| Auth i role | Własne logowanie hasłem, role `user` / `admin`, panel `/[locale]/admin` tylko dla admina. |
| Sekrety | `getSetting()`: najpierw env, potem zaszyfrowane (AES-256-GCM) `app_settings` wpisywane w adminie. |
| AI | OpenAI (Chat Completions z JSON schema, Responses z web search). **Nie ma integracji z Claude/Anthropic API.** |
| ElevenLabs | Scribe v2 Realtime (prompter) i TTS (`/api/tts`). Bez znaczników czasu słów. |
| Publikacja | Upload-Post za interfejsem `SocialProvider`: łączenie kont, wysyłka pliku, planowanie daty, status, analityka, lista komentarzy i odpowiedź. Niezweryfikowane na żywo. |
| Kolejka akceptacji | Brak jako osobnego bytu. Kalendarz publikuje dopiero po kliknięciu użytkownika. |
| Kolejki / joby | **Brak.** Wszystko dzieje się w żądaniu HTTP. |
| Storage plików | **Brak.** Nagrania i gotowe filmy żyją w IndexedDB przeglądarki. |
| Render wideo | Tylko w przeglądarce (canvas + MediaRecorder, 720×1280) w edytorze użytkownika. Brak renderu po stronie serwera, brak Remotion, brak ffmpeg. |
| Mapa systemu | `src/lib/blueprint/` — osiem działów w jednej pętli, tekst w plikach tłumaczeń. **Nie ma agentów ani narzędzi jako danych.** |
| Deploy | Railway, jedna usługa web + Postgres. |

## 2. Co reużywamy, a co budujemy

**Reużywamy**
- logowanie, rolę admina i układ panelu admina,
- `getSetting()` na klucze (dochodzi `ANTHROPIC_API_KEY`, jeśli zostajemy przy Claude),
- `SocialProvider` / Upload-Post do publikacji, planowania i statusów,
- księgę kosztów (wzorzec rezerwacja → rozliczenie) jako wzór dla kosztów per film,
- Blueprint Engine jako punkt wyjścia dla `SystemBlueprint`,
- headless Chromium (`@sparticuz/chromium`) i Playwright do zrzutów ekranów admina,
- tokeny wizualne z `globals.css` jako źródło stylu mapy.

**Budujemy od zera**
- storage obiektowy (S3-zgodny) i wgrywanie dużych plików,
- kolejkę zadań i osobny proces workera,
- bibliotekę b-rolli z tagowaniem,
- `SystemBlueprint` z modułami, agentami i narzędziami + layout,
- kompozycję Remotion (mapa, kamera, impulsy, karty, napisy, przebitki),
- generator skryptu z walidatorem, TTS ze znacznikami czasu, silnik timeline,
- ekran recenzji, warianty językowe, bramkę akceptacji, analitykę wariantów.

## 3. Proponowany schemat danych

Shorts Studio jest globalne (admin), więc dostaje zwykłe tabele relacyjne, nie dokument JSONB użytkownika. Tworzone tym samym mechanizmem co dziś (`CREATE TABLE IF NOT EXISTS` przy starcie), bez wprowadzania ORM.

| Tabela | Najważniejsze pola |
|---|---|
| `shorts_broll_clips` | plik, miniatura, czas, wymiary, fps, `session_id`, `action`, `framing`, `gaze`, `mouth_visible_moving`, `energy`, `screen_replaceable`, `screen_corners`, `segments` (jsonb), tagi, notatki, licznik użyć, status `uploaded → auto_tagged → confirmed` |
| `shorts_voice_profiles` | dostawca, `voice_id`, `model_id`, ustawienia, języki |
| `shorts_blueprints` | `id`, wersja, dokument (jsonb), zapisane pozycje layoutu |
| `shorts_ui_shots` | widok, wersja, plik, rozdzielczość, data |
| `shorts_projects` | temat, blueprint + wersja, słowo-klucz CTA, status |
| `shorts_variants` | projekt, język, `script` (jsonb beatów), audio, mapa słów, status `draft → rendered → approved → scheduled → published`, `approved_by`, `approved_at` |
| `shorts_renders` | wariant, typ (preview/final), plik, postęp, czas, błąd |
| `shorts_jobs` | typ, payload, status, próby, blokada, `run_after` |
| `shorts_costs` | projekt/wariant, dostawca, operacja, jednostki, kwota |
| `shorts_publications` | wariant, platforma, identyfikator zadania u dostawcy, status, klucz idempotencji |
| `shorts_music` | plik, licencja, czas |

## 4. Renderer

**Remotion** — zgodnie z domyślnym wyborem. Uzasadnienie: projekt jest w React/TypeScript, mapa to SVG sterowane czasem, a Remotion Player daje podgląd w adminie z tej samej kompozycji co render końcowy.

Do sprawdzenia przed startem M2:
- **Licencja.** Remotion jest darmowy dla osób i bardzo małych firm, większe potrzebują licencji firmowej. Trzeba potwierdzić próg w aktualnym cenniku.
- **Zgodność z React 19 / Next 16.** Nie sprawdzałem jeszcze instalacji w tym repo.

## 5. Gdzie renderujemy

Rekomendacja: **osobna usługa „worker” na Railway** (ten sam kod, inny proces startowy, obraz z Chrome Headless Shell i ffmpeg), pobierająca zadania z `shorts_jobs` w Postgresie (`FOR UPDATE SKIP LOCKED`). Bez Redisa i bez AWS na start.

Remotion Lambda zostaje jako opcja, gdy rendery staną się wąskim gardłem — wymaga konta AWS i osobnej konfiguracji.

**Czas i koszt na 1 film × 1 język — szacunek, nie pomiar:**
- render 90 s w 1080×1920 / 30 kl./s to 2700 klatek; na małym kontenerze (2 vCPU) spodziewam się rzędu kilku–kilkunastu minut,
- TTS: ok. 1300 znaków na wersję językową,
- skrypt i tłumaczenie: jedno wywołanie modelu każde,
- auto-tagowanie b-rolla: jednorazowo na klip, nie na film.

Prawdziwe liczby zmierzę w M2 na 20-sekundowym demo i wpiszę tutaj.

## 6. Ryzyka i pytania, które wymagają Twojej decyzji

1. **Prawdziwy system kontra mapa ze wzorca.** Zasada briefu: film pokazuje działający system. Dziś działa osiem działów; nie ma agentów typu „Trend Scout”, CRM, przychodu per post, porannego briefu ani automatycznego pobierania komentarzy. Mapa wygenerowana uczciwie będzie dużo prostsza niż we wzorcu. Do wyboru:
   - pokazujemy tylko to, co działa (prostsza mapa),
   - najpierw dobudowujemy brakujące elementy,
   - oznaczamy na mapie elementy „w budowie”.
   Rekomenduję pierwszą opcję z trzecią jako uzupełnieniem. Zdanie „I built a full X” w hooku musi być prawdziwe w dniu publikacji.
2. **Claude czy OpenAI.** Prompt zakłada Claude (skrypt, tłumaczenia, vision). W projekcie jest tylko OpenAI. Mogę dodać Anthropic jako drugiego dostawcę (nowy klucz w adminie) albo zrobić wszystko na OpenAI.
3. **Storage.** Bez niego M1 nie ruszy. Proponuję Cloudflare R2 albo bucket Railway. Potrzebne będą dane dostępowe.
4. **Publikacja.** Upload-Post już obsługuje YouTube, Instagram i TikTok z planowaniem, więc natywne adaptery (quota YouTube, audyt TikToka) nie są potrzebne na start. Rekomenduję zostać przy Upload-Post.
5. **Automatyzacja słowa-klucza.** Odpowiedź na komentarz przez Upload-Post jest w kodzie, ale niezweryfikowana. Prywatna odpowiedź/DM na Instagramie przez Upload-Post — nie wiem, czy jest dostępna; do sprawdzenia w dokumentacji przed M6.
6. **Logotypy narzędzi.** Na mapie pokażemy tylko narzędzia, których system faktycznie używa (OpenAI, ElevenLabs, Upload-Post, platformy), jako ikony integracji, zgodnie z zasadami użycia znaków każdej marki.
7. **Podobieństwo do wzorca.** Filmy referencyjne są jednego twórcy, a jeden z nich ma tytuł identyczny z naszą nazwą produktu. Bierzemy format (plansza, mapa, kamera, napisy), a układ mapy, kolory i typografia będą nasze.
8. **Głos.** Klonowanie robisz sam w ElevenLabs; potrzebuję `voice_id` do M3.
9. **Muzyka.** Potrzebne podkłady z licencją na użycie komercyjne w social mediach.
10. **Feature flag.** `shorts_studio` jako ustawienie w adminie, domyślnie wyłączone.

## 7. Kolejność

M1 (storage + b-rolle) i M2 (blueprint + mapa) są od siebie niezależne. Proponuję zacząć od **M2**, bo nie wymaga storage ani nagrań i od razu pokaże, czy format wygląda dobrze na prawdziwej mapie. M1 ruszy, gdy będzie bucket.
