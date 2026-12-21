# Fotad live

Designkoncept för äkta annonsbilder vid köp och försäljning mellan privatpersoner.
Kursprojekt i ET300I, Högskolan Kristianstad.

Webbappen följer projektplanen och har två flöden. Den är avgränsad till kläder och skor, i sex kategorier: överdelar, underdelar, klänningar, ytterkläder, skor och accessoarer.

Appen har tre flikar: **Köp** (startsidan), **Sälj** och **Mina annonser**.

- **Säljflödet:** säljaren trycker på Sälj ett plagg. Första gången förklaras kameran innan
  webbläsaren frågar om tillstånd. Bild 1 visar varan med ett slumpat antal fingrar bredvid,
  sedan väljer säljaren kategori, och bild 2 och 3 får slumpade instruktioner för kategorin.
  I granskningen kan säljaren ta om bilder och lägga till upp till tre extra livebilder. Sedan
  storlek, skick, pris och titel, förhandsvisning och publicering. Bilderna kan inte ändras
  efter publiceringen, bara texten.
- **Köpflödet:** köparen ser annonserna i ett bildrutnät, märkta först. I annonsen står
  instruktionen på varje bild, hur många bilder som togs inom hur lång tid (inga klockslag),
  och att märkningen inte intygar skicket. Köparen kan säga till om bilderna inte följer
  instruktionerna.

Live-tagning går bara på mobilen. En webbapp kan inte kontrollera att kameran är äkta, och på en
dator kan ett program utge sig för att vara en kamera.

Fungerar inte kameran kan säljaren ladda upp bilder, men då får annonsen ingen märkning.

## Filer

- `index.html` – sidan som laddas
- `style.css` – utseendet
- `app.js` – all logik: skärmar, kamera, lagring

Ingen server, inga externa tjänster och ingen AI. Bilder och annonser sparas bara i
webbläsarens lagring (localStorage) på den enhet som används.

## Publicera med GitHub Pages

1. Skapa ett nytt publikt repository på github.com, till exempel `fotad-live`.
2. Välj **Add file › Upload files** och dra in `index.html`, `style.css`, `app.js` och `README.md`. Välj **Commit changes**.
3. Gå till **Settings › Pages**. Under *Build and deployment* väljer du *Deploy from a branch*, branch `main` och mappen `/ (root)`. Spara.
4. Efter någon minut finns sidan på `https://<ditt-användarnamn>.github.io/fotad-live/`.
5. Öppna länken i ett privat fönster för att kontrollera att den fungerar utan inloggning.

Kameran kräver https, vilket GitHub Pages ger automatiskt.

## Testinställningar

Under (i) på startsidan går det att byta mellan
- kameravy A (instruktionen över kamerabilden) och B (instruktionen före kameran)
- märkningen i annonsen A (tryck på märkningen för förklaring) och B (förklaringen syns i annonsen).

Där finns också testläget, som lägger till en knapp *Testbild* i kameran så att flödet kan provas utan att fota. Stäng av testläget före användartesterna.

Knappen för att radera all testdata används efter varje testperson.
