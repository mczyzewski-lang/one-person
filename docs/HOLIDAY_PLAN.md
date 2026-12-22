# Plan na święta — one-person.ai jako samodzielny biznes

Stan: **propozycja do akceptacji**. Ten plik jest backlogiem i regulaminem samodzielnej pracy agenta. Nic z niego nie jest jeszcze wykonane.

## 1. Cel

Po świętach produkt ma dać się **sprzedać i obsłużyć bez ręcznej pracy właściciela**: obcy człowiek wchodzi na stronę, zakłada konto, przechodzi okres próbny, płaci, nagrywa i publikuje film, a właściciel widzi w panelu, ile to kosztowało i ile zarobił.

Miara: jedna pełna ścieżka „wejście → konto → pierwszy scenariusz → nagranie → montaż → publikacja → płatność” przechodzi w automatycznym teście i raz na żywo z prawdziwymi kontami.

## 2. Jak pracuje agent

**Rytm.** Jedna sesja dziennie (zadanie cykliczne). Każda sesja:
1. czyta ten plik i `docs/WORKLOG.md`,
2. bierze pierwszą nieodhaczoną pozycję z najwyższego priorytetu, której nic nie blokuje,
3. buduje, uruchamia typy, lint, testy i sprawdza zmianę w przeglądarce (komputer i telefon),
4. robi trzy przejścia oceny (niżej),
5. zapisuje zmianę na gałęzi roboczej i dopisuje wpis do dziennika.

**Trzy przejścia oceny** — to sposoby patrzenia, nie gwarancja wyniku:
- **Oferta (kryteria Hormoziego):** czy widać wynik, czas, wysiłek i ryzyko; czy obietnica ma pokrycie; czy następny krok jest jeden.
- **Konwersja:** pierwszy ekran, tarcie w formularzach, jasność przycisków, szybkość, telefon. Bez ruchu na stronie to zasady, nie pomiar.
- **Uczciwość:** żadnych zmyślonych liczb, opinii ani logotypów; funkcja niesprawdzona na żywo jest tak opisana.

**Dziennik (`docs/WORKLOG.md`).** Jeden wpis na sesję: co zrobione, jak sprawdzone, co niesprawdzone, co czeka na decyzję. Właściciel czyta go co 2–3 dni.

**Bezpieczniki.**
- Praca tylko na gałęzi roboczej; nic nie trafia na produkcję bez właściciela.
- Bez nowych płatnych generacji (obrazy, wideo, głos) ponad ustalony limit; limit domyślny: 0.
- Sekrety tylko w zmiennych środowiska; e-mail właściciela i dane użytkowników nie wychodzą do usług zewnętrznych.
- Nie usuwam plików ani tras bez wpisu w dzienniku i powodu.
- Pozycja zablokowana brakiem klucza lub decyzji trafia do sekcji 3 i sesja bierze następną.

## 3. Decyzje i dostępy potrzebne od właściciela

| # | Co | Po co | Bez tego |
|---|---|---|---|
| D1 | Klucze testowe Stripe | płatności | logika powstanie, ale niesprawdzona |
| D2 | Klucz OpenAI w środowisku testowym | scenariusze, research, obrazy | zostaje „napisane, niesprawdzone” |
| D3 | Doładowanie ElevenLabs + limit wydatków | prompter na żywo, brakujące 6 klipów | zdjęcia zamiast klipów na 3 stronach |
| D4 | Plan Upload-Post pozwalający łączyć konta | publikacja, komentarze | publikacja niesprawdzona |
| D5 | Magazyn plików (np. R2 / bucket Railway) | nagrania poza przeglądarką | nagrania giną przy zmianie urządzenia |
| D6 | Dostawca e-maili (np. Resend / Postmark) | potwierdzenie adresu, reset hasła | brak e-maili |
| D7 | Ceny i plany (sekcja 4) | cennik, Stripe | cennik zostaje propozycją |
| D8 | Dane firmy, VAT, kto wystawia faktury | faktury, regulamin | brak faktur |
| D9 | Która gałąź wdraża się na produkcję | bezpieczna praca | — |
| D10 | Dopisanie hostów usług w ustawieniach sieci sesji | testy integracji z tej sesji | testy tylko z podstawionymi odpowiedziami |
| D11 | Potwierdzenie obietnic z filmów: „ok. godziny w tygodniu”, „klienci z publikacji”, instrukcja wideo, budżet na start | publikacja filmów | filmy czekają |

## 4. Plany do sprzedaży — propozycja

Założenie z kodu: 1 kredyt to ok. 0,04 USD kosztu dostawców; plan ma zostawiać ok. 80% marży na kosztach AI (hosting, publikacja, magazyn i prowizje płatności liczą się osobno).

| Pozycja | Cena | Zawartość | Uwagi |
|---|---|---|---|
| **Okres próbny** | 0 | 14 dni, 100 kredytów, bez karty | twardy limit kosztu na konto: 5 USD |
| **Solo** (główna oferta) | 89 USD / 79 EUR miesięcznie | 450 kredytów, ok. 6 rolek z transkrypcją i publikacją | jedyny plan na start |
| **Solo roczny** | 10 miesięcy w cenie 12 | to samo | do decyzji |
| **Dokupienie kredytów** | pakiety, np. 100 / 300 / 1000 | bez wygasania w trakcie subskrypcji | cena za kredyt wyższa niż w planie |
| **Wdrożenie** (jednorazowo) | do decyzji | ustawienie profilu, marki i pierwszych scenariuszy razem z właścicielem | tylko jeśli właściciel chce to świadczyć |

Do sprawdzenia w pierwszym tygodniu: realny koszt jednej rolki od researchu do publikacji (dziś to szacunek) i czy generowanie wideo (60 kredytów za klip) ma być w planie, czy tylko z dokupionych kredytów.

## 5. Backlog

Legenda: **P0** — bez tego nie da się sprzedawać; **P1** — potrzebne, żeby klient został; **P2** — wzrost; **P3** — porządki. `[klucz Dn]` oznacza zależność z sekcji 3.

### P0 — sprzedaż i podstawy

- [ ] **Płatności Stripe:** checkout, subskrypcja Solo, portal klienta, webhooki, dokupienie kredytów, nieudana płatność, anulowanie. Kredyty z planu dopisywane do księgi po opłaceniu. `[D1, D7]`
  - Gotowe, gdy: test przechodzi „próbny → płatny → odnowienie → anulowanie” na kluczach testowych, a księga kredytów się zgadza.
- [ ] **Koniec okresu próbnego:** blokada akcji płatnych, ekran „wybierz plan”, dane zostają.
- [ ] **E-maile transakcyjne:** potwierdzenie adresu, reset hasła, powitanie, 3 dni przed końcem próby, koniec próby, potwierdzenie płatności. Pięć języków. `[D6]`
- [ ] **Magazyn nagrań:** nagrania i gotowe filmy na serwerze zamiast tylko w przeglądarce; limity rozmiaru; usuwanie. `[D5]`
- [ ] **Zadania w tle:** kolejka w bazie i osobny proces: zaplanowana publikacja, sprawdzanie statusu, monitorowanie komentarzy.
- [ ] **Ścieżka na żywo:** jedno przejście całej ścieżki z prawdziwymi kontami; każda integracja dostaje w `docs/IMPLEMENTATION_STATUS.md` status „sprawdzone / niesprawdzone” z datą. `[D2, D3, D4]`
- [ ] **Prawo:** regulamin, prywatność, zgody na cookies, zwroty, eksport i usunięcie konta. Treść jako szkic do przeglądu przez prawnika. `[D8]`
- [ ] **Cennik:** strona z planem, kalkulatorem „ile rolek z kredytów”, pytaniami o płatność. `[D7]`

### P1 — produkt, który się trzyma

- [ ] **Wdrożenie nowego użytkownika do pierwszego nagrania:** lista kroków z postępem, puste stany z jednym następnym krokiem, przykładowy projekt.
- [ ] **Studio — automatyczne wstawki:** grafiki i wstawki dobierane z treści scenariusza (obiecane w rozmowie, dziś niezbudowane).
- [ ] **Studio — generowanie wideo:** dziś tylko informacja o koszcie.
- [ ] **Społeczność:** monitorowanie w tle, identyfikatory postów z Upload-Post, DM-y jeśli dostawca pozwala. `[D4]`
- [ ] **Analityka dla użytkownika:** wyniki publikacji, „co nagrać dalej” na podstawie prawdziwych danych.
- [ ] **Panel właściciela:** użytkownicy, lejek, koszt dostawców na konto, marża, zwroty, flagi funkcji.
- [ ] **Pomiar:** zdarzenia w produkcie i na stronie, lejek od wejścia do płatności, prosty mechanizm testów A/B.
- [ ] **Bezpieczeństwo:** potwierdzony e-mail przed akcjami płatnymi, limity żądań, kopie bazy, dziennik zdarzeń konta.
- [ ] **Telefon:** aplikacja instalowana z przeglądarki, nagrywanie i prompter sprawdzone na iOS i Androidzie (wymaga urządzeń właściciela).

### P2 — wzrost

- [ ] **Strona:** decyzja „obecna czy `/copy`”, potem jedna wersja dla produktu, strony głównej i ośmiu profesji.
- [ ] **Strony porównań:** zespół AI a agencja, freelancer, samodzielne narzędzia. Tylko fakty do sprawdzenia.
- [ ] **Strony pod wyszukiwarki:** profesja × problem × język, z treści, które już mamy (pytania odbiorców, hooki).
- [ ] **Centrum pomocy:** pierwsze kroki, prompter, montaż, publikacja, kredyty, płatności.
- [ ] **Program poleceń:** kredyty za polecenie, po uruchomieniu płatności.
- [ ] **Shorts Studio:** decyzje z `docs/shorts-studio/PLAN.md`, brakujące klipy, wersje DE/ES/FR. `[D3, D11]`
- [ ] **Profile społecznościowe:** po założeniu kont — podpięcie linków na stronie.

### P3 — żmudna praca na tokeny

- [ ] **Testy całej ścieżki** w przeglądarce (konto, onboarding, treści, prompter z podstawionym mikrofonem, studio, kalendarz, ustawienia, płatności testowe).
- [ ] **Przegląd pięciu języków** strona po stronie: długości, łamanie, nieprzetłumaczone klucze, spójność nazw („Jedno-osobowy”).
- [ ] **Dostępność i telefon:** kontrast, fokus, klawiatura, czytnik, cele dotyku.
- [ ] **Szybkość:** obrazy, czcionki, rozmiar paczek, pierwsze wyświetlenie.
- [ ] **Hallmark:** uruchomienie ich lintera, jeśli właściciel na to zezwoli; inaczej ręczna lista zasad.
- [ ] **Porządki:** nieużywane klucze tłumaczeń i komponenty, dokumentacja w `docs/` zgodna ze stanem kodu.

## 6. Kolejność na dwa tygodnie

1. **Dni 1–3:** płatności w trybie testowym, koniec próby, cennik, testy całej ścieżki.
2. **Dni 4–6:** e-maile, magazyn nagrań, zadania w tle.
3. **Dni 7–9:** wdrożenie użytkownika do pierwszego nagrania, panel właściciela, pomiar.
4. **Dni 10–12:** strona (po decyzji o `/copy`), centrum pomocy, strony porównań.
5. **Dni 13–14:** przegląd języków, dostępność, szybkość, podsumowanie i lista „co sprawdzić na żywo”.

Kolejność zmienia się, gdy brakuje klucza: wtedy sesja bierze pierwszą niezablokowaną pozycję niżej.

## 7. Czego agent nie zrobi sam

- Nie zmierzy konwersji bez ruchu na stronie.
- Nie sprawdzi integracji bez kluczy i dostępu sieciowego.
- Nie przetestuje nagrywania na prawdziwym telefonie.
- Nie zastąpi prawnika ani księgowego: teksty prawne i faktury są szkicami.
- Nie potwierdzi obietnic marketingowych — to decyzja właściciela (D11).
