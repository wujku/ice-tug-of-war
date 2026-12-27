# Zimowe Gry

Gry dla dwóch osób na dwóch telefonach. Bez konta i bez instalacji.

**Zagraj: https://wujku.github.io/ice-tug-of-war/**

- **Foczy curling:** zamiast kamieni po lodzie suną foki. Rzut jak z procy, a pocieranie ekranu wydłuża ślizg i prostuje tor. 3 rundy po 3 foki, punkty dostaje ten, kto leży najbliżej środka tarczy.
- **Mini golf:** oboje gracie jednocześnie na tych samych dołkach i widzicie piłkę rywala na żywo. 5 z 13 dołków, losowanych co mecz. Wygrywa mniej uderzeń, a przy remisie krótszy czas.
- **Chlup!** Ruletka dla dzieci: foka ukrywa kruche kry wśród dziewięciu, a gracze na zmianę wybierają, na którą skoczy ich bohater. W pierwszej rundzie krucha jest jedna, w każdej następnej o jedną więcej. Kto wpadnie, wypływa w kole ratunkowym. Raz w meczu można oddać skok. Przegrywa ten, komu zmoknie cała trójka.
- **Hop po lodzie:** oboje skaczecie jednocześnie przez ten sam świat: między saniami i ratrakami, po krach i po pękającym lodzie. Z tyłu goni zamieć. Każdy ma 3 serca, wygrywa ten, kto dojdzie dalej.
- **Kręgle:** rzuty na zmianę na wspólnym torze, 5 kolejek ze zwykłą punktacją za strike i spare. Im szybsze machnięcie, tym mocniejszy rzut: lekki łatwo podkręcić, a najmocniejszy trochę znosi na boki. Każdy rzut widać na obu telefonach. Przy remisie jest dogrywka.
- **Bitwa na śnieżki:** machnięcie palcem w górę rzuca śnieżkę na ekran rywala, przesuwanie na boki to uniki. Można się kryć za zaspami, które kruszą się od trafień. Wygrywa 5 trafień.
- **Wieża z prezentów:** Twoja postać na lince wozi prezenty, stuknięcie upuszcza je na wieżę. Krzywa wieża runie i zabiera jedno z 3 serc, a idealny rzut wysyła rywalowi wiatr. Wygrywa ten, komu na końcu stoi więcej prezentów.
- **Cymbergaj:** telefony leżą górnymi krawędziami do siebie i tworzą jedno lodowisko. Krążek przelatuje z ekranu na ekran, gra toczy się do 5 goli. W długiej wymianie krążek przyspiesza, a mapka pokazuje połowę rywala.
- **Przeciąganie liny:** kto szybciej stuka, ten wciąga rywala do przerębla.

1. Otwórz stronę i stuknij **Wyślij link**. Kod pokoju widać w menu, a **Nowy link** zakłada nowy pokój. Tam też (**Zmień**) wpisujesz nick i wybierasz postać: pingwina, bałwana, renifera, morsa, Mikołaja albo elfa. Druga osoba widzi jedno i drugie w każdej grze, a przeglądarka je pamięta.
2. Druga osoba otwiera link w przeglądarce.
3. Oboje wybieracie tę samą grę i stukacie **Gram**.

W każdej grze można też ćwiczyć z komputerem.

Na iPhonie grę można mieć jako aplikację: w Safari **Udostępnij**, potem **Do ekranu początkowego**. Ikona pamięta pokój, z którego ją dodano, więc najpierw oboje otwórzcie ten sam link.

## Jak to działa

To statyczna strona, nie ma kroku budowania.

- `index.html`: wygląd, menu i rysunki.
- `gra.js`: część wspólna, czyli menu, parowanie, rundy, rewanż i teksty.
- `lina.js`, `cymbergaj.js`, `wieza.js`, `sniezki.js`, `kregle.js`, `hop.js`, `chlup.js`, `curling.js`, `golf.js`: zasady i rysowanie poszczególnych gier. Nowa gra to nowy plik, który dopisuje się do `G.games`, oraz karta w menu.
- `room.js`: łączy dwa telefony po WebRTC. Kod pokoju jest w adresie po znaku `#`.
- `ikona.svg`, `apple-touch-icon.png`, `favicon.svg`, `favicon.png`: ikona na ekran główny (źródło i gotowy obraz) oraz ikonka karty.
- **Numer wersji** to `?v=` przy skryptach w `index.html`; widać go na dole menu. Po każdej zmianie podnieś go przy wszystkich skryptach naraz: otwarte gry, także te z ikony na ekranie głównym, poznają po nim, że mają się odświeżyć.
- `peerjs.min.js`: [PeerJS](https://peerjs.com) 1.5.5, licencja MIT (`LICENSE-peerjs.txt`).

Telefony odnajdują się przez publiczny serwer PeerJS (`0.peerjs.com`), potem łączą się bezpośrednio, a gdy sieć na to nie pozwala, przez publiczne serwery pośredniczące PeerJS.

Odwiedziny liczy [GoatCounter](https://www.goatcounter.com) (skrypt na końcu `index.html`), bez plików cookie. Każdy rozpoczęty mecz zapisuje jako zdarzenie z nazwą gry: `dwoje-…`, gdy gracie we dwoje (zgłasza go tylko jeden telefon), i `komputer-…`, gdy gra się z komputerem. Kod pokoju, nick i postać nie są do niego wysyłane, a wejścia przez `localhost` się nie liczą.

Trudność ustawia się w jednym miejscu: stała `K` na początku `cymbergaj.js` (wielkość pionka, krążka i bramki, prędkości), `wieza.js` (szybkość wahania, kołysanie, liczba serc), `sniezki.js` (zapas i prędkość śnieżek, szybkość postaci, siła zasp), `kregle.js` (prędkość i siła rzutu, celowanie, podkręcenie, fizyka; obok `FRAMES`, liczba kolejek), `hop.js` (prędkości, odstępy, zamieć, pękanie lodu), `chlup.js` (liczba kier, kruche na start i co rundę, czasy), `curling.js` (tarcie, skręcanie, pocieranie; obok `ENDS` i `TEAM`) i `golf.js` (tarcie, zasięg; obok `HOLES`, a w `COURSE` układ dołków).

Po zmianie pliku `.js` podnieś numer `?v=` w `index.html`, żeby telefony nie używały starej kopii.

Uruchomienie lokalne: `python3 -m http.server`, potem http://localhost:8000.
