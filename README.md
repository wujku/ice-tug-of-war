# ice-tug-of-war

Przeciąganie liny na lodzie: prosta gra dla dwóch osób na dwóch telefonach. Bez konta i bez instalacji.

**Zagraj: https://wujku.github.io/ice-tug-of-war/**

1. Otwórz stronę i stuknij **Wyślij link**.
2. Druga osoba otwiera link w przeglądarce.
3. Oboje stukacie **Gram**, a po odliczaniu jak najszybciej w ekran. Przerębel stale rośnie, przegrywa ten, kto wpadnie do wody.

Bez drugiej osoby można ćwiczyć z komputerem.

## Jak to działa

To statyczna strona, nie ma kroku budowania.

- `index.html`: cała gra. Każdy telefon wysyła tylko własny stan (licznik stuknięć, numer rundy), a porażkę ogłasza ten, kto przegrał.
- `room.js`: łączy dwa telefony po WebRTC. Kod gry jest w adresie po znaku `#`.
- `peerjs.min.js`: [PeerJS](https://peerjs.com) 1.5.5, licencja MIT (`LICENSE-peerjs.txt`).

Telefony odnajdują się przez publiczny serwer PeerJS (`0.peerjs.com`), potem łączą się bezpośrednio, a gdy sieć na to nie pozwala, przez publiczne serwery pośredniczące PeerJS.

Uruchomienie lokalne: `python3 -m http.server`, potem http://localhost:8000.
