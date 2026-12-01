# Wzorzec formatu — analiza pięciu filmów referencyjnych

Źródło: pięć plików dostarczonych przez właściciela projektu (720×1280, 30 kl./s). Analiza obrazu z klatek co 1,5 s i z wykrywania cięć; ścieżki dźwiękowej nie transkrybowałem. Służy jako specyfikacja formatu, nie jako materiał do kopiowania: układ, kolory, typografia i osoba w kadrze mają być nasze.

## Liczby

| Film | Długość | Twarde cięcia | Wstawki „z życia” |
|---|---|---|---|
| One-Person Company | 114 s | 16 | 6 |
| Claude Automated System | 55 s | 11 | 6 |
| AI Financial Operating System | 68 s | 17 | 7 |
| 137 AI Agents | 105 s | 14 | 0 |
| One-Person Social Media Team | 83 s | 13 | 5 |

Wniosek: prawie wszystkie twarde cięcia to wejście i wyjście wstawki z człowiekiem. Poza nimi obraz jest jednym ciągłym ruchem kamery po mapie.

## Budowa filmu (wspólna dla wszystkich)

1. **Plansza (0–3 s):** biały kadr, logotypy narzędzi, tytuł w dwóch liniach, pod nim cała mapa w pomniejszeniu. Napis „I built an AI…”.
2. **Zajawka UI (3–8 s):** mapa szarzeje (ciemna półprzezroczysta zasłona), nad nią wjeżdża jedna karta z ekranem interfejsu, podmieniana 2–3 razy.
3. **Przegląd (8–13 s):** szybki najazd na środek mapy i powrót do całości.
4. **Wstawka z człowiekiem (ok. 1 s)** przed pierwszym modułem.
5. **Moduły (po 15–18 s):** kamera zatrzymuje się na panelu modułu; reszta mapy jest przyciemniona, panel modułu zostaje jasny. Nad panelem zmieniają się karty UI co 1,5–3 s, część wjeżdża z obrotem w perspektywie. Każdy moduł kończy wstawka z człowiekiem.
6. **„Mózg” / wynik:** karta z tablicą wyników i jasnozielonym paskiem podsumowania.
7. **Zamknięcie:** dwie wstawki z człowiekiem pod rząd („One person,” / „zero employees,”), powrót do pełnej mapy i planszy — ostatnia klatka równa pierwszej.

Dwa filmy (One-Person Company, 137 Agents) mają dodatkowy typ sceny: **czyste białe tło z małym schematem 3–4 węzłów**, który rysuje się krok po kroku (kalendarz, faktura, okno czatu), bez mapy w tle.

## Mapa

- białe tło, cienkie szare ramki paneli, przerywane połączenia w 2–3 kolorach (szary, niebieski, czerwony),
- panele grup z nagłówkiem, w środku kafelki agentów: nazwa + dwie ikony narzędzi,
- jeden ciemny blok (terminal / „knowledge layer”) jako kontrast,
- mapa jest dużo większa niż kadr; pełny widok służy tylko do planszy i powrotów.

## Napisy

- 1–3 słowa naraz, białe, gruby czarny obrys, bez tła,
- stałe miejsce: ok. 72% wysokości kadru,
- interpunkcja zostaje (kropki, przecinki), bez wersalików,
- identyczne na mapie i na wstawkach z człowiekiem.

## Wstawki „z życia”

Zawsze 1,0–1,3 s (w zamknięciu do 2 s), zawsze na granicy sekcji, nigdy w środku modułu. Ta sama osoba, to samo ciemne stanowisko z monitorami, klawiaturą i mikrofonem na ramieniu, kolorowe światło LED na ścianie. Osoba nie mówi do kamery.

Powtarzające się ujęcia:

| Ujęcie | Kadr | Gdzie pada |
|---|---|---|
| gest do kamery zza biurka | z góry, z przodu | po hooku |
| ręce na głowie, patrzy w monitor | zza pleców | przed pierwszym modułem („nothing goes live until…”) |
| wskazuje palcem ekran | z boku, od tyłu | między modułami |
| stoi z laptopem, patrzy w dół | z przodu, plan średni | przed „mózgiem” |
| pisze na klawiaturze | z boku | zamknięcie, dwa razy pod rząd |
| stoi, gestykuluje przy monitorach | plan szeroki | przejście do innego działu |

## Co z tego wynika dla Shorts Studio

- Tempo: ok. 5 wstawek na 80–90 s, każda ok. 1,1 s. Nasze demo ma 3 po 1,2 s na 25 s — proporcja jest zbliżona.
- Brakuje nam: przyciemniania mapy poza aktywnym modułem z kartami UI nad nim, kart wjeżdżających w perspektywie, scen „czysty schemat na białym tle”, kursora oraz dłuższych postojów na module zamiast przeskoków po pojedynczych kafelkach.
- Napisy u nas są wersalikami; we wzorcu są zwykłym zapisem z interpunkcją.
- Wstawki we wzorcu są ciemne i „biurkowe”. Nowy zestaw przykładowych klipów (`public/media/shorts/desk-*.mp4`) idzie w tę stronę, z fioletowym światłem marki.

## Skrypt wzorca („The One-Person Social Media Team”) — szkielet

Odczytany z napisów wypalonych w obrazie. Zapisuję kolejność i funkcję zdań, nie pełny tekst.

| # | Funkcja | Jak to brzmi we wzorcu |
|---|---|---|
| 1 | Hook | „I built an AI social media team for a one-person company with zero employees.” |
| 2 | Obietnica | daje dokładny schemat za darmo, „Let me show you.” |
| 3 | Zakres | „It handles everything: research, content, posting and reporting” |
| 4 | Obiekcja | „but nothing goes public until you sign off on it.” |
| 5 | Moduł 1: Research | trendy tygodnia, posty konkurencji, pytania z komentarzy, hooki topowych filmów |
| 6 | Moduł 2: Content | tydzień treści „in your voice”, kolejka akceptacji |
| 7 | Moduł 3: Posting and community | publikacja na każdej platformie, odpowiedzi, DM-y, oznaczanie leadów |
| 8 | Mózg | „it tracks the money, not just the likes”, poranne podsumowanie na jedną stronę |
| 9 | Zamknięcie | „One person, zero employees, a full social media team.” + komentarz ze słowem-kluczem |

## Nasz skrypt (wersja 2, krótka)

Ten sam szkielet co wzorzec, jedno zdanie na moduł, od drugiego zdania mówi do widza („ty”). Tylko to, co produkt faktycznie robi.

| # | EN | PL |
|---|---|---|
| 1 | I built an AI social media team for a one-person business. With zero employees. | Zbudowałem zespół AI do social mediów dla jednoosobowej firmy. Bez żadnego pracownika. |
| 2 | You get customers from posting, and your part takes about an hour a week. AI does the rest. | Zdobywasz klientów z publikacji, a twoja część zajmuje około godziny w tygodniu. Resztę robi AI. |
| 3 | It looks complicated. It isn't. You talk, you record, you approve. | Wygląda na skomplikowane. Nie jest. Mówisz, nagrywasz, zatwierdzasz. |
| 4 | Nothing goes public until you press approve. | Nic nie wychodzi do sieci, dopóki nie klikniesz „Akceptuj”. |
| 5 | Module one: research. Don't know what to record? It finds what your audience keeps asking, and hands you ready scripts. | Moduł pierwszy: research. Nie wiesz, co nagrać? Sprawdza, o co twoi odbiorcy pytają w kółko, i daje ci gotowe scenariusze. |
| 6 | Module two: content. Hate memorizing lines? You read from a teleprompter that follows your voice. Captions and titles are added automatically. | Moduł drugi: treści. Nie umiesz mówić z pamięci? Czytasz z promptera, który podąża za twoim głosem. Napisy i tytuły dodają się automatycznie. |
| 7 | Module three: publishing. No time to post everywhere? You pick the platforms and the time, and it posts when you approve. | Moduł trzeci: publikacja. Nie masz czasu wrzucać wszędzie? Wybierasz platformy i godzinę, a film wychodzi, gdy zatwierdzisz. |
| 8 | One brain learns from your results, so every post makes the next one better. | Jeden mózg uczy się na twoich wynikach, więc każda publikacja poprawia następną. |
| 9 | One person, zero employees, | Jedna osoba, zero pracowników, |
| 10 | a full social media team. Comment TEAM, and I'll send you the video walkthrough and a starter budget of AI credits. You can record your first video today. | cały zespół social media. Napisz w komentarzu TEAM, a wyślę ci instrukcję wideo i budżet na start na tokeny AI. Pierwszy film nagrasz jeszcze dziś. |

Twierdzenia do potwierdzenia przez właściciela przed publikacją: „około godziny w tygodniu” (niezmierzone), „klienci z publikacji” (obietnica wyniku), „instrukcja wideo” (musi istnieć, zanim film ją obieca), „budżet na start na tokeny AI” (konto próbne musi faktycznie dostawać kredyty). Słowo-klucz w komentarzu jest bez polskich znaków i wspólne dla wersji językowych: TEAM.

Każdy moduł: nazwa → ból widza (pytanie na ekranie) → co robi zespół → plakietka „Z głowy: …”. Powód „teraz” w CTA to zdanie „Pierwszy film nagrasz jeszcze dziś” — bez sztucznego limitu; prawdziwy limit (np. liczba miejsc) można dodać tylko, jeśli faktycznie istnieje.

Wersja niszowa `film.pl-therapist.json` (psychoterapeuta): inne zdania 1, 2, 5, 6, 7 i przykładowe treści na kartach; reszta wspólna z wersją PL.

Nie weszło do skryptu: automatyczne dodawanie infografik i wygenerowanych wideo przy montażu — edytor tego nie robi.

Czas każdego zdania pochodzi z długości nagrania lektora (`src/lib/shorts/film.json`, `film.pl.json`); obraz jest do nich przypięty.

## Wymowa w wersjach językowych

Tekst dla lektora różni się od napisów tam, gdzie zapis ortograficzny dałby nienaturalną wymowę. Napisy zostają w normalnej pisowni.

| Język | „research” | „AI” | Uwagi |
|---|---|---|---|
| PL | „risercz” | „ej-aj” | potwierdzone przez właściciela |
| EN | bez zmian | bez zmian | |
| DE | do sprawdzenia przed nagraniem | „KI” („ka-i”) albo angielskie „ej-aj” | w mowie potocznej częściej „KI” |
| ES | do sprawdzenia | „IA” („i-a”) | skrót od „inteligencia artificial” |
| FR | do sprawdzenia | „IA” („i-a”) | skrót od „intelligence artificielle” |

Wiersze DE/ES/FR to założenia do potwierdzenia przez osobę mówiącą w danym języku, zanim powstanie nagranie.
