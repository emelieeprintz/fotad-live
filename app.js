'use strict';
/* Fotad live – webbapp för designkonceptet, enligt projektplanen (delprov 1).

   Två flöden:
   - Säljflödet: säljaren börjar i kameran. Första bilden får en slumpad allmän instruktion.
     Efter den väljer säljaren kategori, och bild 2 och 3 får slumpade instruktioner för kategorin.
     Annonsen publiceras märkt "Fotad live" med datum.
   - Köpflödet: köparen ser annonsen, vilken instruktion säljaren fick för varje bild
     och vad märkningen innebär (och inte innebär).

   Reservväg (riskanalysen): fungerar inte kameran kan säljaren ladda upp bilder,
   men då får annonsen ingen märkning.

   Tjänsten använder ingen AI. Allt körs i webbläsaren. Annonser och bilder sparas bara
   i webbläsarens lagring (localStorage) på den egna enheten och skickas aldrig till någon server.

   Innehåll i filen:
   1. Instruktioner
   2. Lagring
   3. Hjälpfunktioner och ikoner
   4. Kameran
   5. Säljflödet
   6. Köpflödet
   7. Info och testinställningar
   8. Navigering */

/* ---------- 1. Instruktioner ---------- */

const ANTAL_BILDER = 3;
const ANTAL_STEG = 4; // 1 Fota  2 Granska  3 Om varan  4 Publicera (kategorin väljs i kameran efter första bilden)
const MAX_EXTRA = 3;  // extra livebilder utan instruktion, som säljaren kan lägga till i granskningen
const NYCKEL_KAMERAINTRO = 'fotadlive.kameraintro'; // har säljaren sett förklaringen av kameran?

// Avgränsning: kläder och skor. Sex kategorier täcker alla plagg, så det finns inget val för
// "annat" (allmänna instruktioner vore lättare att fuska med). Instruktionerna skrevs som förslag
// med AI-stöd och valdes ut mot kriterier; appen visar bara den färdiga listan.
// Instruktionerna använder vardagliga ord och säger exakt vad, var och hur – ofta med säljarens
// hand i bilden – så att en färdig bild från nätet sällan passar.

// Första bilden tas innan kategorin är vald: en allmän instruktion som passar alla varor. En av fem slumpas.
// Första bilden har ett slumpat antal fingrar bredvid varan (1–5). En bild som förberetts i förväg
// kan inte veta antalet, så den som vill fotografera en skärm måste skapa en ny falsk bild för varje annons.
// Varan ligger ner, så att ena handen är fri för fingrarna och den andra håller telefonen.
const ALLMANNA = ['Lägg varan på golvet och håll upp {f} bredvid den', 'Lägg varan på ett bord och visa {f} bredvid den', 'Lägg varan platt och fotografera den uppifrån, med {f} bredvid'];
const FINGRAR = ['ett finger', 'två fingrar', 'tre fingrar', 'fyra fingrar', 'fem fingrar'];
const forstaInstruktion = () => blanda(ALLMANNA)[0].replace('{f}', blanda(FINGRAR)[0]);

// Varför köparen vill se detaljen. Visas under instruktionen, så att den känns som hjälp och inte som kontroll.
// Reglerna går efter ord i instruktionen; den första som passar används.
const VARFOR = [
  [/finger|fingrar/, 'Fingrarna visar att bilden tas just nu'],
  [/lappen med tvättråd/, 'Köpare vill se material och tvättråd'],
  [/lappen eller märket|märket/, 'Märket visar vad varan är'],
  [/lappen i nacken|storleken/, 'Köpare vill se storleken'],
  [/sulan/, 'Sulan visar hur mycket skon har använts'],
  [/söm/, 'Sömmar visar kvalitet och slitage'],
  [/nedre kanten|kanten/, 'Kanterna visar slitage'],
  [/hälen|bakdel/, 'Hälen slits först'],
  [/tån/, 'Tån visar skavanker'],
  [/tyget|materialet/, 'Köpare vill se materialet på riktigt'],
  [/insidan|ficka/, 'Insidan visar skicket'],
  [/baksidan/, 'Köpare vill se hela varan, inte bara framsidan'],
  [/axeln|axelbandet|kragen|luvan/, 'Visar passform och slitage'],
  [/bredvid varandra/, 'Visar att paret hör ihop'],
  [/hela den|hela varan|uppifrån|från sidan|snett/, 'Första bilden visar hela varan'],
  [/handen/, 'Handen visar att bilden tas nu']
];
const varfor = instr => (VARFOR.find(([monster]) => monster.test(instr || '')) || [null, ''])[1];

// Storlekar per kategori, som knappar i "Om varan"
const STORLEKAR = {
  klader: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
  skor: ['35', '36', '37', '38', '39', '40', '41', '42', '43', '44', '45', '46'],
  accessoarer: ['One size', 'S', 'M', 'L']
};
const storlekarFor = kat => kat === 'skor' ? STORLEKAR.skor : kat === 'accessoarer' ? STORLEKAR.accessoarer : STORLEKAR.klader;
// Början på ett titelförslag per kategori; säljaren skriver till märke och färg
const TITELORD = { overdelar: 'Tröja', underdelar: 'Byxor', klanningar: 'Klänning', ytterklader: 'Jacka', skor: 'Skor', accessoarer: 'Väska' };

// Bild 2 och 3: två av fem instruktioner för kategorin slumpas när kategorin är vald.
const KATEGORIER = {
  overdelar: { namn: 'Överdelar', exempel: 'Tröjor, skjortor', instruktioner: ['Håll lappen med tvättråd mellan två fingrar och fotografera den', 'Vänd plagget ut och in och fotografera en söm med fingret på', 'Vik ned kanten vid halsen och fotografera lappen i nacken', 'Fotografera nedre kanten nära, med tummen på kanten', 'Nyp ihop tyget med två fingrar och fotografera det nära'] },
  underdelar: { namn: 'Underdelar', exempel: 'Byxor, kjolar', instruktioner: ['Håll lappen med tvättråd mellan två fingrar och fotografera den', 'Vik ned kanten vid midjan och fotografera insidan av den', 'Vänd plagget ut och in och fotografera en söm med fingret på', 'Fotografera nedre kanten på ett ben eller kjolen nära, med tummen på', 'Lägg plagget med baksidan upp och håll i midjan med en hand'] },
  klanningar: { namn: 'Klänningar', exempel: 'Klänningar, jumpsuits', instruktioner: ['Håll lappen med tvättråd mellan två fingrar och fotografera den', 'Fotografera kanten vid halsen uppifrån, med en hand som håller i den', 'Vänd plagget ut och in och fotografera en söm med fingret på', 'Fotografera nedre kanten nära, med tummen på kanten', 'Håll i ena axeln eller axelbandet och fotografera det nära'] },
  ytterklader: { namn: 'Ytterkläder', exempel: 'Jackor, kappor', instruktioner: ['Håll lappen med tvättråd mellan två fingrar och fotografera den', 'Stoppa handen i en ficka och fotografera öppningen', 'Öppna plagget och fotografera insidan med handen på den', 'Fotografera kragen eller luvan uppifrån med handen på', 'Lägg plagget med baksidan upp och håll i ena axeln'] },
  skor: { namn: 'Skor', exempel: 'Sneakers, kängor', instruktioner: ['Håll en sko med sulan uppåt och fotografera hela sulan', 'Fotografera skons bakdel från sidan, med handen på hälen', 'Titta in i skon och fotografera storleken som står där', 'Fotografera skon framifrån med tummen på tån', 'Ställ skorna bredvid varandra och fotografera dem uppifrån'] },
  accessoarer: { namn: 'Accessoarer', exempel: 'Väskor, mössor', instruktioner: ['Håll lappen eller märket mellan två fingrar och fotografera det nära', 'Vänd varan och fotografera baksidan med handen på', 'Fotografera en kant eller söm nära, med fingret på', 'Fotografera materialet nära, med fingret på det', 'Håll varan i handen och fotografera den uppifrån'] }
};

// En tidig testversion sparade instruktionen som ett objekt. Gör om till text.
const textAv = i => typeof i === 'string' ? i : (i?.text ?? '');

/* ---------- 2. Lagring ---------- */

const NYCKEL_ANNONSER = 'fotadlive.annonser';
const NYCKEL_INSTALLNINGAR = 'fotadlive.installningar';

function lasJson(nyckel, standard) {
  try { return JSON.parse(localStorage.getItem(nyckel)) ?? standard; } catch { return standard; }
}
function hamtaAnnonser() { return lasJson(NYCKEL_ANNONSER, []); }
function sparaAnnonser(lista) { localStorage.setItem(NYCKEL_ANNONSER, JSON.stringify(lista)); }

// Testinställningar: variant av kameravyn (A/B), av märkningens förklaring (A/B)
// och testläge (hoppa över kameran med testbilder). Testläget är av som standard.
// Inbäddad i en annan sida (till exempel en förhandsvisning i Claude) blockeras ofta kameran,
// så där är testläget på från början. På den vanliga länken är det av.
const inbaddad = (() => { try { return window.self !== window.top; } catch { return true; } })();
function installningar() { return Object.assign({ kamera: 'A', markning: 'B', testlage: inbaddad }, lasJson(NYCKEL_INSTALLNINGAR, {})); }
function sparaInstallningar(i) { localStorage.setItem(NYCKEL_INSTALLNINGAR, JSON.stringify(i)); }

// Utkastet är annonsen som säljaren håller på att skapa. Det finns bara i minnet.
let utkast = null;
function nyttUtkast() {
  utkast = { kategori: null, instruktioner: [], bilder: [], live: true, titel: '', pris: '', skick: '', omtag: null, visadInstruktion: {}, timer: false, extraLage: false, storlek: '', titelAuto: true };
}
const antalTagna = () => utkast.bilder.slice(0, ANTAL_BILDER).filter(Boolean).length;
const antalExtra = () => utkast.bilder.slice(ANTAL_BILDER).filter(Boolean).length;

/* ---------- 3. Hjälpfunktioner och ikoner ---------- */

const app = document.getElementById('app');
const $ = sel => document.querySelector(sel);

// Gör text säker att visa (så att t.ex. en titel med < > inte tolkas som kod)
function skydda(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const datumText = tid => new Date(tid).toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', year: 'numeric' });

function blanda(lista) {
  const kopia = [...lista];
  for (let i = kopia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kopia[i], kopia[j]] = [kopia[j], kopia[i]];
  }
  return kopia;
}

const svg = (inne, storlek = 22, extra = '') => `<svg width="${storlek}" height="${storlek}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${inne}</svg>`;
const IKON_KAMERA = svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 16);
const IKON_KAMERA_STOR = svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 26);
const IKON_KAMERA_AV = svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/><path d="M3 3l18 18"/>', 48, 'stroke-width="1.6"');
const IKON_PLUS = svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>');
const IKON_MINA = svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>');
const IKON_FLAGGA = svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', 18);
const IKON_TIMER = svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>', 22);
const IKON_TILLBAKA = svg('<path d="M15 5l-7 7 7 7"/>');
const IKON_STANG = svg('<path d="M6 6l12 12M18 6L6 18"/>');
const IKON_INFO = svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>');
const IKON_INFO_LITEN = svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 15, 'stroke-width="2.2"');
const IKON_OGA = svg('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>', 16);
const IKON_KOP = svg('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>', 20);
const IKON_BILDER = svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m21 16-5-5-8 8"/>', 20);
const IKON_OMTAG = svg('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/>', 16, 'stroke-width="2.2"');
const IKON_CHEVRON = svg('<path d="m9 6 6 6-6 6"/>', 16, 'stroke-width="2.2" class="chevron"');
const IKON_JA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Intygar"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const IKON_NEJ = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" role="img" aria-label="Intygar inte"><path d="M6 6l12 12M18 6L6 18"/></svg>';

const kat = inne => svg(inne, 20, 'stroke-width="2"');
const KAT_IKON = {
  overdelar: kat('<path d="M8.5 4 3 7l2 4 3-1.5V20h8V9.5l3 1.5 2-4-5.5-3c-.5 1.5-1.8 2.5-3.5 2.5S9 5.5 8.5 4z"/>'),
  underdelar: kat('<path d="M6 3h12l1 18h-5l-2-11-2 11H5z"/><path d="M6 6h12"/>'),
  klanningar: kat('<path d="M9 3h6l-1 5 5 13H5l5-13z"/><path d="M10 8h4"/>'),
  ytterklader: kat('<path d="M8 4 3 7v13h5V10M16 4l5 3v13h-5V10"/><path d="M8 4h8l-4 5zM12 9v11M8 20h8"/>'),
  skor: kat('<path d="M3 9.5 7 8.5l1.5-2.5H12l1.5 4 4.5 1c2 .5 3 1.5 3 3v2H3z"/><path d="M3 16v2h18v-2"/>'),
  accessoarer: kat('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>')
};
const KAT_FARG = { overdelar: '#AF52DE', underdelar: '#007AFF', klanningar: '#FF2D55', ytterklader: '#30B0C7', skor: '#FF9500', accessoarer: '#34C759' };

// Sidhuvud i säljflödet: tillbaka-knapp och stegstapel
function sidhuvud(tillbaka, steg, hoger = '') {
  const knapp = tillbaka ? `<a href="${tillbaka}" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a>` : '<span></span>';
  const stapel = steg
    ? `<div class="stapel" role="progressbar" aria-label="Steg ${steg} av ${ANTAL_STEG}" aria-valuenow="${steg}" aria-valuemin="1" aria-valuemax="${ANTAL_STEG}">${Array.from({ length: ANTAL_STEG }, (_, i) => `<div class="${i < steg ? 'klar' : ''}"></div>`).join('')}</div>`
    : '';
  return `<header class="topp">${knapp}${hoger}</header>${stapel}`;
}

// Flikrad längst ned: Köp är startsidan, Sälj är en handling, egna annonser har ett eget ställe.
// Så skulle Fotad live sitta i en plattform: ett steg i säljflödet och en märkning i köpflödet.
function flikrad(aktiv) {
  const flik = (namn, href, ikon, text) =>
    `<a class="flik${aktiv === namn ? ' aktiv' : ''}" href="${href}"${aktiv === namn ? ' aria-current="page"' : ''}>${ikon}<span>${text}</span></a>`;
  return `<nav class="flikar" aria-label="Huvudmeny">${flik('kop', '#/', IKON_KOP, 'Köp')}${flik('salj', '#/salj', IKON_PLUS, 'Sälj')}${flik('mina', '#/mina', IKON_MINA, 'Mina annonser')}</nav>`;
}

// Märkningen. Som knapp öppnar den förklaringen.
function markning(tid, { paBild = false, knapp = false } = {}) {
  const inne = `${IKON_KAMERA}Fotad live · ${datumText(tid)}`;
  const klass = `markning${paBild ? ' paBild' : ''}`;
  // Som knapp får märkningen en ⓘ, så att köparen ser att den går att trycka på
  return knapp
    ? `<button type="button" class="${klass}" data-forklara aria-label="Fotad live, ${datumText(tid)}. Visa vad märkningen betyder">${inne}<span class="markning-info">${IKON_INFO_LITEN}</span></button>`
    : `<span class="${klass}">${inne}</span>`;
}

// Vad märkningen intygar och inte intygar (projektplanen 2.4 och 2.5)
// Att bilderna togs i en följd, utan klockslag. Projektplanen (3.1): märkningen ska avslöja
// så lite som möjligt om säljaren, därför visas hur lång tid fotograferingen tog men inte när.
const tidsrad = annons => {
  const tider = annons.bilder.map(b => b.tid).filter(Boolean);
  if (!tider.length) return '';
  const minuter = Math.max(1, Math.ceil((Math.max(...tider) - Math.min(...tider)) / 60000));
  const antal = `${tider.length} ${tider.length === 1 ? 'bild' : 'bilder'}`;
  return minuter <= 1 ? `${antal} tagna inom en minut` : `${antal} tagna inom ${minuter} minuter`;
};
const forklaringsrader = (tid, annons) => `
  <div class="rad">${IKON_JA}<span>Fotad i appens kamera ${datumText(tid)}${annons ? '. ' + tidsrad(annons) : ''}</span></div>
  <div class="rad">${IKON_JA}<span>Säljaren följde en slumpad instruktion per bild</span></div>
  <div class="rad" style="color: var(--text2)">${IKON_NEJ}<span>Garanterar inte skicket</span></div>
  <div class="rad" style="color: var(--text2)">${IKON_NEJ}<span>Kan inte se om kameran fotade en skärm</span></div>`;

// Förminskar en bild så att den tar mindre plats i lagringen (max 1280 px på längsta sidan)
function tillJpeg(kalla, bredd, hojd) {
  const skala = Math.min(1, 1280 / Math.max(bredd, hojd));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bredd * skala);
  canvas.height = Math.round(hojd * skala);
  canvas.getContext('2d').drawImage(kalla, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}

// Läser en uppladdad bildfil (bara i reservvägen)
function lasFil(fil) {
  return new Promise((klar, fel) => {
    const bild = new Image();
    const url = URL.createObjectURL(fil);
    bild.onload = () => { URL.revokeObjectURL(url); klar(tillJpeg(bild, bild.naturalWidth, bild.naturalHeight)); };
    bild.onerror = fel;
    bild.src = url;
  });
}

// Testläge: en grå testbild med instruktionen, så att flödet kan provas utan att fota
function testbild(instruktion, nr) {
  const canvas = document.createElement('canvas');
  canvas.width = 960; canvas.height = 1280;
  const c = canvas.getContext('2d');
  c.fillStyle = '#D6D6D2'; c.fillRect(0, 0, 960, 1280);
  c.fillStyle = '#6b6b66'; c.textAlign = 'center';
  c.font = '600 56px -apple-system, system-ui, sans-serif';
  c.fillText(`Testbild ${nr + 1}`, 480, 600);
  c.font = '40px -apple-system, system-ui, sans-serif';
  // Radbryt instruktionen så att den får plats i bilden
  const rader = [''];
  for (const ord of instruktion.split(' ')) {
    const prov = (rader[rader.length - 1] + ' ' + ord).trim();
    if (c.measureText(prov).width > 820) rader.push(ord); else rader[rader.length - 1] = prov;
  }
  rader.forEach((rad, i) => c.fillText(rad, 480, 680 + i * 52));
  return canvas.toDataURL('image/jpeg', 0.8);
}

const minskadRorelse = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 4. Kameran ---------- */

let strom = null; // kamerans videoström. Hålls öppen medan säljaren tar sina tre bilder.

async function startaKamera() {
  if (strom && strom.getVideoTracks().some(spar => spar.readyState === 'live')) return strom;
  // Kameran fungerar bara på säkra sidor (https)
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    const fel = new Error('Sidan måste öppnas via en https-adress för att kameran ska fungera.');
    fel.name = 'OsakerSida';
    throw fel;
  }
  // "environment" = bakre kameran
  strom = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
    audio: false
  });
  return strom;
}

function stoppaKamera() {
  if (strom) strom.getTracks().forEach(spar => spar.stop());
  strom = null;
}

/* ---------- 5. Säljflödet ---------- */

// Avbryt säljflödet. Finns det tagna bilder frågar appen först, så att ingen förlorar arbete av misstag.
function avbrytFraga() {
  if (!utkast || !utkast.bilder.some(Boolean)) { utkast = null; location.hash = '#/salj'; return; }
  let ark = $('#avbrytark');
  if (!ark) {
    document.body.insertAdjacentHTML('beforeend', `<dialog class="ark" id="avbrytark" aria-labelledby="avbryt-rubrik">
      <div class="ark-inne">
        <div class="grabber" aria-hidden="true"></div>
        <h2 id="avbryt-rubrik">Slänga bilderna?</h2>
        <p>Du har tagit ${utkast.bilder.filter(Boolean).length} ${utkast.bilder.filter(Boolean).length === 1 ? 'bild' : 'bilder'}. De försvinner om du avbryter.</p>
        <div class="knappar">
          <button class="knapp fara" id="slang" type="button">Släng bilderna</button>
          <button class="knapp2" id="fortsatt" type="button">Fortsätt</button>
        </div>
      </div>
    </dialog>`);
    ark = $('#avbrytark');
    ark.addEventListener('close', () => ark.remove());
    $('#fortsatt').addEventListener('click', () => ark.close());
    $('#slang').addEventListener('click', () => { ark.close(); utkast = null; stoppaKamera(); location.hash = '#/salj'; });
  }
  ark.showModal();
}

// Live-tagning bara på mobilen. En webbapp kan inte kontrollera att kameran är äkta, och på en dator
// kan ett program utge sig för att vara en kamera. Kontrollen går att lura, men stänger den enklaste vägen.
const arMobil = () => navigator.maxTouchPoints > 0 && window.matchMedia('(pointer: coarse)').matches;

// Startar säljflödet. Första gången visas en kort förklaring av kameran innan webbläsaren frågar.
function borjaSalja() {
  nyttUtkast();
  if (!arMobil() && !installningar().testlage) { location.hash = '#/salj/dator'; return; }
  utkast.instruktioner = [forstaInstruktion()]; // bild 2 och 3 får instruktioner när kategorin är vald
  location.hash = localStorage.getItem(NYCKEL_KAMERAINTRO) ? '#/salj/kamera' : '#/salj/kameraintro';
}

// Sälj: visar resultatet, en märkt annons, i stället för att förklara stegen.
// En enda huvudhandling: Sälj ett plagg.
function vyStart() {
  const exempel = 'Håll lappen med tvättråd mellan två fingrar och fotografera den';
  app.innerHTML = `<main class="sida med-flikar">
    <header class="topp"><span class="symbol-namn"><img src="ikon.svg" alt="" width="28" height="28">Fotad live</span>
      <button class="glasknapp" id="info" type="button" aria-label="Om Fotad live">${IKON_INFO}</button></header>
    ${installningar().testlage ? '<p class="testlage-flagga">Testläge på: kameran kan hoppas över. Stäng av under (i) före användartester.</p>' : ''}
    <h1 class="stor-titel">Sälj kläder och skor</h1>
    <figure class="exempelkort" aria-label="Exempel på en annons">
      <div class="bildram">
        ${markning(Date.now(), { paBild: true })}
        <figcaption class="pa-bild"><span>Instruktion till säljaren</span><strong>${exempel}</strong></figcaption>
      </div>
      <p class="exempel-text"><strong>Så här ser din annons ut.</strong> Du fotar i appen och följer en instruktion per bild. Då ser köparen att bilderna är tagna nu.</p>
    </figure>
    <div class="handling"><button class="knapp" id="borja" type="button">${IKON_KAMERA}Sälj ett plagg</button></div>
  </main>
  ${flikrad('salj')}
  ${infoark()}`;
  $('#borja').addEventListener('click', borjaSalja);
  kopplaInfoark();
}

// På en dator: förklara varför märkningen kräver mobilen, och erbjud uppladdning utan märkning
function vyDator() {
  app.innerHTML = `<main class="sida">
    <header class="topp"><a href="#/salj" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a></header>
    <div class="intro">
      <div class="intro-ikon">${IKON_KAMERA_STOR}</div>
      <h1 class="stor-titel">Fotad live kräver mobilen</h1>
      <p class="ingress">På en dator kan ett program låtsas vara en kamera. Därför går det bara att fota live med mobilens kamera.</p>
      <p>Öppna sidan på mobilen: <strong>emelieeprintz.github.io/fotad-live</strong></p>
    </div>
    <div class="handling knappar">
      <a class="knapp2" href="#/salj/nekad">Ladda upp utan märkning</a>
    </div>
  </main>`;
}

// Förklaring av kameran, bara första gången: varför appen vill använda kameran och vad som händer med bilderna
function vyKameraintro() {
  app.innerHTML = `<main class="sida">
    <header class="topp"><a href="#/" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a></header>
    <div class="intro">
      <div class="intro-ikon">${IKON_KAMERA_STOR}</div>
      <h1 class="stor-titel">Du fotar i appen</h1>
      <div class="grupp">
        <div class="listrad"><span class="listrad-text"><strong>Köparen ser att bilderna är tagna nu</strong><small>Inte hämtade från nätet eller tagna för länge sedan</small></span></div>
        <div class="listrad"><span class="listrad-text"><strong>En instruktion per bild</strong><small>Den visar vad köpare vill se, till exempel lappen eller sulan</small></span></div>
        <div class="listrad"><span class="listrad-text"><strong>Bilderna stannar på telefonen</strong><small>Tills du själv publicerar annonsen</small></span></div>
      </div>
    </div>
    <div class="handling knappar">
      <button class="knapp" id="slapa" type="button">${IKON_KAMERA}Slå på kameran</button>
      <a class="knapp2" href="#/salj">Inte nu</a>
    </div>
  </main>`;
  $('#slapa').addEventListener('click', () => {
    localStorage.setItem(NYCKEL_KAMERAINTRO, '1');
    location.hash = '#/salj/kamera';
  });
}

// Efter första bilden: vad är det? Kategorin avgör instruktionerna för bild 2 och 3.
function vyKategori() {
  const kort = Object.entries(KATEGORIER).map(([nyckel, k]) => `
    <button class="katval" type="button" data-kategori="${nyckel}" style="--kat: ${KAT_FARG[nyckel]}">
      <span class="katkort-ikon">${KAT_IKON[nyckel]}</span><span class="katval-text"><strong>${k.namn}</strong><small>${k.exempel}</small></span></button>`).join('');
  app.innerHTML = `<main class="kamera">
    <header class="topp">
      <button class="glasknapp mork" id="stang" type="button" aria-label="Avbryt">${IKON_STANG}</button>
      <div class="stapel mork" aria-hidden="true" style="flex: 1; margin: 0 8px">${Array.from({ length: ANTAL_STEG }, (_, i) => `<div class="${i < 1 ? 'klar' : ''}"></div>`).join('')}</div>
      <span style="width: 44px"></span>
    </header>
    <div class="sokare"><img src="${utkast.bilder[0].data}" alt="Din första bild">
      <div class="katark" role="dialog" aria-labelledby="katrubrik">
        <h2 id="katrubrik">Vad är det?</h2>
        <p>Välj det som passar bäst, så får du rätt instruktioner</p>
        <div class="katval-rad">${kort}</div>
        <button class="lanklik" id="tamom" type="button">Ta om bilden</button>
      </div>
    </div>
  </main>`;
  document.querySelectorAll('[data-kategori]').forEach(knapp => knapp.addEventListener('click', () => {
    const vald = knapp.dataset.kategori;
    utkast.kategori = vald;
    utkast.instruktioner = [utkast.instruktioner[0], ...blanda(KATEGORIER[vald].instruktioner).slice(0, ANTAL_BILDER - 1)];
    visa(); // tillbaka till kameran med bild 2
  }));
  $('#tamom').addEventListener('click', () => { utkast.bilder[0] = null; visa(); });
  $('#stang').addEventListener('click', avbrytFraga);
}

// Steg 1: kameran. En slumpad instruktion per bild. Bilden flyger ned till sin plats.
async function vyKamera() {
  if (utkast.bilder[0] && !utkast.kategori && utkast.live) { vyKategori(); return; }
  const forstaSaknade = Array.from({ length: ANTAL_BILDER }, (_, i) => i).find(i => !utkast.bilder[i]);
  const extra = utkast.extraLage; // extra bild utan instruktion, från granskningen
  const nr = extra ? utkast.bilder.length : (utkast.omtag ?? forstaSaknade); // vilken bild som ska tas
  if (nr == null) { location.hash = '#/salj/granska'; return; }
  const variant = extra ? 'A' : installningar().kamera;
  const instr = extra ? null : utkast.instruktioner[nr];
  const franGranska = extra || utkast.omtag != null; // då leder krysset tillbaka till granskningen
  const tillbaka = franGranska ? '#/salj/granska' : '#/salj';
  const prickar = Array.from({ length: ANTAL_BILDER }, (_, i) => `<span class="prick ${utkast.bilder[i] && i !== nr ? 'klar' : ''} ${i === nr ? 'nu' : ''}"></span>`).join('');

  // Variant B: instruktionen visas först, stort
  if (variant === 'B' && !utkast.visadInstruktion[nr]) {
    app.innerHTML = `<main class="sida">
      ${sidhuvud(tillbaka, 1)}
      <div class="instr-stor">
        <div class="prickar" aria-label="Bild ${nr + 1} av ${ANTAL_BILDER}">${prickar}</div>
        <h1>${skydda(instr)}</h1>
        ${varfor(instr) ? `<p class="varfor">${varfor(instr)}</p>` : ''}
      </div>
      <div class="handling" style="display: flex; justify-content: center">
        <button class="rund-knapp" id="oppna" type="button" aria-label="Öppna kameran">${IKON_KAMERA_STOR}</button>
      </div>
    </main>`;
    $('#oppna').addEventListener('click', () => { utkast.visadInstruktion[nr] = true; visa(); });
    return;
  }

  const tummar = extra ? '' : Array.from({ length: ANTAL_BILDER }, (_, i) => utkast.bilder[i] && i !== nr
    ? `<img src="${utkast.bilder[i].data}" alt="" data-tumme="${i}">`
    : `<span class="${i === nr ? 'aktiv' : ''}" data-tumme="${i}"></span>`).join('');
  const instruktionsruta = extra
    ? `<div class="instr-kort"><span class="etikett">Extra bild</span><strong>Visa en vinkel, en detalj eller en skada</strong></div>`
    : variant === 'A'
      ? `<div class="instr-kort"><span class="etikett">Bild ${nr + 1} av ${ANTAL_BILDER}</span><strong>${skydda(instr)}</strong>${varfor(instr) ? `<span class="varfor">${varfor(instr)}</span>` : ''}</div>`
      : `<div class="instr-chip">${skydda(instr)}</div>`;

  app.innerHTML = `<main class="kamera">
    <header class="topp">
      <button class="glasknapp mork" id="stang" type="button" aria-label="Stäng kameran">${IKON_STANG}</button>
      <div class="stapel mork" aria-hidden="true" style="flex: 1; margin: 0 8px">${Array.from({ length: ANTAL_STEG }, (_, i) => `<div class="${i < 1 ? 'klar' : ''}"></div>`).join('')}</div>
      <button class="glasknapp mork timer ${utkast.timer ? 'pa' : ''}" id="timer" type="button" aria-pressed="${utkast.timer}" aria-label="Självutlösare, 3 sekunder">${IKON_TIMER}<span>3</span></button>
    </header>
    <div class="sokare" id="sokare">
      <div class="vantar" id="vantar">${IKON_KAMERA_STOR}<span>Tillåt kameran för att fota live</span></div>
      <video id="video" autoplay playsinline muted></video>
      ${instruktionsruta}
      <div class="mork-varning" id="morkt" hidden>Det är mörkt. Tänd en lampa eller gå närmare ett fönster.</div>
      <div class="nedrakning" id="nedrakning" hidden></div>
    </div>
    <div class="kamerarad">
      <div class="tummar">${tummar}</div>
      <button class="avtryckare" id="avtryckare" aria-label="Ta bild${instr ? ': ' + skydda(instr) : ''}" type="button" disabled><span></span></button>
      ${installningar().testlage ? '<button class="testknapp" id="testbild" type="button">Testbild</button>' : '<span></span>'}
    </div>
    <div class="fel" id="fel" hidden></div>
  </main>`;

  // Krysset: tillbaka till granskningen, eller avbryt med fråga om bilder redan är tagna
  $('#stang').addEventListener('click', () => {
    if (franGranska) { utkast.extraLage = false; utkast.omtag = null; location.hash = '#/salj/granska'; }
    else avbrytFraga();
  });

  // Självutlösare: tre sekunder innan bilden tas, så att båda händerna är fria
  $('#timer').addEventListener('click', () => {
    utkast.timer = !utkast.timer;
    $('#timer').classList.toggle('pa', utkast.timer);
    $('#timer').setAttribute('aria-pressed', utkast.timer);
  });

  // Efter en bild: nästa instruktion, eller granskningen när alla tre är tagna (eller efter omtag/extra bild)
  function efterBild() {
    const tillGranska = franGranska || antalTagna() >= ANTAL_BILDER;
    utkast.omtag = null; utkast.extraLage = false;
    if (tillGranska) location.hash = '#/salj/granska';
    else visa(); // nästa instruktion, kameran är fortfarande på
  }

  // Testläge: hoppa över kameran. Kopplas innan kameran startar, så att knappen fungerar även utan kamera.
  $('#testbild')?.addEventListener('click', () => {
    utkast.bilder[nr] = { data: testbild(instr || 'Extra bild', nr), tid: Date.now(), instruktion: instr, extra };
    efterBild();
  });

  const video = $('#video');
  try {
    await startaKamera();
  } catch (fel) {
    if (!document.body.contains(video)) return; // användaren har redan lämnat skärmen
    // I testläget stannar man kvar, så att testknappen går att använda även utan kamera
    if (fel.name === 'NotAllowedError' && !installningar().testlage) { location.hash = '#/salj/nekad'; return; }
    $('#vantar').hidden = true;
    $('#fel').textContent = fel.name === 'OsakerSida' ? fel.message : `Kameran kunde inte startas (${fel.name}).`;
    $('#fel').hidden = false;
    return;
  }
  if (!document.body.contains(video)) return;

  video.srcObject = strom;
  const redo = () => { video.play().catch(() => {}); $('#vantar').hidden = true; $('#avtryckare').disabled = false; };
  if (video.readyState >= 1) redo(); else video.addEventListener('loadedmetadata', redo, { once: true });

  // Mörkervarning: appen räknar ut hur ljus bilden är (medelvärdet av pixlarna, ingen AI)
  const matare = document.createElement('canvas');
  matare.width = 32; matare.height = 24;
  const mc = matare.getContext('2d', { willReadFrequently: true });
  const kollaLjus = setInterval(() => {
    if (!document.body.contains(video)) { clearInterval(kollaLjus); return; }
    if (!video.videoWidth) return;
    mc.drawImage(video, 0, 0, 32, 24);
    const px = mc.getImageData(0, 0, 32, 24).data;
    let summa = 0;
    for (let i = 0; i < px.length; i += 4) summa += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    $('#morkt').hidden = summa / (px.length / 4) > 55;
  }, 700);

  let upptagen = false;
  const taBild = () => {
    if (!video.videoWidth || upptagen) return; // videon har ingen bild ännu, eller en bild tas redan
    upptagen = true;
    if (!utkast.timer) { knapp(); return; }
    // Självutlösare: räkna ned 3, 2, 1
    const ruta = $('#nedrakning');
    let kvar = 3;
    ruta.hidden = false; ruta.textContent = kvar;
    const tick = setInterval(() => {
      kvar -= 1;
      if (!document.body.contains(ruta)) { clearInterval(tick); return; }
      if (kvar > 0) { ruta.textContent = kvar; return; }
      clearInterval(tick); ruta.hidden = true; knapp();
    }, 1000);
  };
  $('#avtryckare').addEventListener('click', taBild);

  function knapp() {
    const data = tillJpeg(video, video.videoWidth, video.videoHeight);
    utkast.bilder[nr] = { data, tid: Date.now(), instruktion: instr, extra };
    $('#avtryckare').disabled = true;
    $('#sokare').classList.add('blixt');
    const gaVidare = efterBild;
    // Kvitto utan text: bilden krymper och flyger ned till sin plats bland miniatyrerna
    const mal = $(`[data-tumme="${nr}"]`);
    if (minskadRorelse() || !mal || !Element.prototype.animate) { setTimeout(gaVidare, 250); return; }
    const fran = $('#sokare').getBoundingClientRect();
    const till = mal.getBoundingClientRect();
    const flyg = document.createElement('img');
    flyg.src = data;
    flyg.className = 'flygbild';
    Object.assign(flyg.style, { left: fran.left + 'px', top: fran.top + 'px', width: fran.width + 'px', height: fran.height + 'px' });
    document.body.append(flyg);
    const dx = till.left - fran.left, dy = till.top - fran.top;
    flyg.animate([
      { transform: 'translate(0,0) scale(1)', borderRadius: '28px' },
      { transform: `translate(${dx}px, ${dy}px) scale(${till.width / fran.width}, ${till.height / fran.height})`, borderRadius: '60px' }
    ], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished.then(() => { flyg.remove(); gaVidare(); });
  }
}

// Reservväg: kameran nekad eller fungerar inte. Uppladdade bilder får ingen märkning.
function vyNekad() {
  app.innerHTML = `<main class="sida">
    ${sidhuvud('#/salj', 1)}
    <div class="nekad-bild">${IKON_KAMERA_AV}</div>
    <h1 class="stor-titel" style="text-align: center">Kameran är avstängd</h1>
    <p style="text-align: center">Slå på den under Inställningar › Safari › Kamera.<br>Utan kameran kan annonsen inte märkas.</p>
    <div class="handling knappar">
      <a class="knapp" href="#/salj/kamera">${IKON_OMTAG}Försök igen</a>
      <label class="knapp2" for="fil">${IKON_BILDER}Ladda upp <span class="omarkt">Ingen märkning</span></label>
      <input type="file" id="fil" accept="image/*" multiple hidden>
      ${inbaddad || installningar().testlage ? '<button class="knapp2" id="testa" type="button">Testa med testbilder</button>' : ''}
    </div>
  </main>`;
  // Bara i förhandsvisningen eller testläget: slå på testläget och gå tillbaka till kameran
  $('#testa')?.addEventListener('click', () => {
    sparaInstallningar(Object.assign(installningar(), { testlage: true }));
    location.hash = '#/salj/kamera';
  });
  $('#fil').addEventListener('change', async e => {
    const filer = [...e.target.files].slice(0, ANTAL_BILDER);
    if (!filer.length) return;
    const bilder = await Promise.all(filer.map(lasFil));
    utkast.live = false;
    utkast.bilder = bilder.map(data => ({ data, tid: Date.now(), instruktion: null }));
    location.hash = '#/salj/uppgifter';
  });
}

// Steg 2: granska. Alla bilder stora, med instruktion. Ta om vilken som helst, lägg till extra livebilder.
function vyGranska() {
  if (!utkast.live || antalTagna() < ANTAL_BILDER || !utkast.kategori) { location.hash = '#/salj/kamera'; return; }
  const rutor = utkast.bilder.map((b, i) => b ? `
    <figure class="granska-bild">
      <button class="granska-ram" type="button" data-omtag="${i}" aria-label="Ta om bilden${b.instruktion ? ': ' + skydda(b.instruktion) : ''}">
        <img src="${b.data}" alt=""><span class="omtag-ikon">${IKON_OMTAG}</span>
      </button>
      ${b.extra ? `<button class="ta-bort" type="button" data-tabort="${i}" aria-label="Ta bort extra bild">${IKON_STANG}</button>` : ''}
      <figcaption>${b.extra ? 'Extra bild' : skydda(b.instruktion)}</figcaption>
    </figure>` : '').join('');
  const kanLaggaTill = antalExtra() < MAX_EXTRA;
  app.innerHTML = `<main class="sida">
    <header class="topp"><button class="glasknapp" id="stang" type="button" aria-label="Avbryt">${IKON_STANG}</button>
      <div class="stapel" aria-hidden="true" style="flex: 1; margin: 0 8px">${Array.from({ length: ANTAL_STEG }, (_, i) => `<div class="${i < 2 ? 'klar' : ''}"></div>`).join('')}</div><span style="width: 44px"></span></header>
    <h1 class="stor-titel">Dina bilder</h1>
    <p class="lofte">Tryck på en bild för att ta om den</p>
    <div class="granska-rutnat">
      ${rutor}
      ${kanLaggaTill ? `<button class="lagg-till" id="laggtill" type="button">${IKON_KAMERA_STOR}<span>Lägg till bild</span><small>En vinkel eller en skada</small></button>` : ''}
    </div>
    <div class="botten"><button class="knapp" id="nasta" type="button" style="width: 100%">Nästa</button></div>
  </main>`;
  $('#stang').addEventListener('click', avbrytFraga);
  document.querySelectorAll('[data-omtag]').forEach(k => k.addEventListener('click', () => {
    const i = Number(k.dataset.omtag);
    if (utkast.bilder[i].extra) { utkast.bilder.splice(i, 1); utkast.extraLage = true; } // en extra bild tas om som en ny extra bild
    else utkast.omtag = i;
    location.hash = '#/salj/kamera';
  }));
  document.querySelectorAll('[data-tabort]').forEach(k => k.addEventListener('click', () => {
    utkast.bilder.splice(Number(k.dataset.tabort), 1);
    visa();
  }));
  $('#laggtill')?.addEventListener('click', () => { utkast.extraLage = true; location.hash = '#/salj/kamera'; });
  $('#nasta').addEventListener('click', () => { location.hash = '#/salj/uppgifter'; });
}

// Steg 3: om varan. Storlek och skick som knappar, pris med sifferknappar, titeln föreslås.
function vyUppgifter() {
  if (!utkast.bilder.some(Boolean)) { location.hash = '#/salj/kamera'; return; }
  if (utkast.live && (antalTagna() < ANTAL_BILDER || !utkast.kategori)) { location.hash = '#/salj/kamera'; return; }
  const skick = ['Nyskick', 'Mycket bra', 'Bra', 'Använd'];
  const storlekar = storlekarFor(utkast.kategori);
  const knapprad = (namn, val, vald) => val.map(v => `<button type="button" class="val ${vald === v ? 'vald' : ''}" data-${namn}="${v}" aria-pressed="${vald === v}">${v}</button>`).join('');
  const titelForslag = () => TITELORD[utkast.kategori] ? `${TITELORD[utkast.kategori]}${utkast.storlek ? `, storlek ${utkast.storlek}` : ''}` : '';
  if (utkast.titelAuto) utkast.titel = titelForslag();
  const uppladdade = utkast.live ? '' : `<div class="bildrad">${utkast.bilder.map((b, i) => `<div class="bildval"><span class="bildval-ram"><img src="${b.data}" alt="Bild ${i + 1}"></span></div>`).join('')}</div><span class="omarkt">Ingen märkning</span>`;
  app.innerHTML = `<main class="sida">
    ${sidhuvud(utkast.live ? '#/salj/granska' : '#/salj', 3)}
    <h1 class="stor-titel">Om varan</h1>
    ${uppladdade}
    <form id="form" class="form" novalidate>
      <div class="falt"><span class="falt-namn" id="storlek-namn">Storlek</span>
        <div class="valrad ${storlekar.length > 6 ? 'rulla' : ''}" role="group" aria-labelledby="storlek-namn">${knapprad('storlek', storlekar, utkast.storlek)}</div></div>
      <div class="falt"><span class="falt-namn" id="skick-namn">Skick</span>
        <div class="valrad delad" role="group" aria-labelledby="skick-namn">${knapprad('skick', skick, utkast.skick)}</div></div>
      <div class="grupp">
        <label class="formrad"><span>Pris</span><span class="med-enhet"><input id="pris" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="0" value="${skydda(utkast.pris)}"><span>kr</span></span></label>
        <label class="formrad"><span>Titel</span><input id="titel" maxlength="60" placeholder="Till exempel: Jeansjacka, storlek M" value="${skydda(utkast.titel)}"></label>
      </div>
      <p class="fel-text" id="saknas" hidden></p>
      <div class="botten"><button class="knapp" type="submit" style="width: 100%">${IKON_OGA}Förhandsvisa</button></div>
    </form>
  </main>`;
  const sparaFalt = () => { utkast.titel = $('#titel').value.trim(); utkast.pris = $('#pris').value.replace(/\D/g, ''); };
  const valKnappar = (namn, efter) => document.querySelectorAll(`[data-${namn}]`).forEach(k => k.addEventListener('click', () => {
    sparaFalt();
    utkast[namn] = k.dataset[namn];
    document.querySelectorAll(`[data-${namn}]`).forEach(x => { x.classList.toggle('vald', x === k); x.setAttribute('aria-pressed', x === k); });
    efter?.();
  }));
  valKnappar('storlek', () => { if (utkast.titelAuto) { utkast.titel = titelForslag(); $('#titel').value = utkast.titel; } });
  valKnappar('skick');
  $('#titel').addEventListener('input', () => { utkast.titelAuto = false; });
  // Ett tryck i ett föreslaget titelfält markerar texten, så att den är lätt att skriva över eller fylla på
  $('#titel').addEventListener('focus', e => { if (utkast.titelAuto) e.target.setSelectionRange(e.target.value.length, e.target.value.length); });
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    sparaFalt();
    const saknas = [!utkast.storlek && 'storlek', !utkast.skick && 'skick', !utkast.pris && 'pris', !utkast.titel && 'titel'].filter(Boolean);
    if (saknas.length) { $('#saknas').textContent = `Fyll i ${saknas.join(', ')}.`; $('#saknas').hidden = false; return; }
    location.hash = '#/salj/forhandsvisa';
  });
}

// Gör om utkastet till en annons. Märkningens datum = när första bilden togs.
function utkastTillAnnons() {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kategori: utkast.kategori,
    titel: utkast.titel,
    pris: utkast.pris,
    skick: utkast.skick,
    storlek: utkast.storlek,
    live: utkast.live,
    tid: utkast.bilder[0].tid,
    bilder: utkast.bilder.filter(Boolean).map(b => ({ data: b.data, instruktion: b.instruktion, tid: b.tid, extra: !!b.extra }))
  };
}

// Steg 3: förhandsvisning och publicering
function vyForhandsvisa() {
  if (!utkast.titel) { location.hash = '#/salj/uppgifter'; return; }
  app.innerHTML = `<main class="sida">
    ${sidhuvud('#/salj/uppgifter', 4, `<span class="vy-chip">${IKON_OGA}Köparens vy</span>`)}
    ${annonsHtml(utkastTillAnnons())}
    <div class="botten knappar">
      <button class="knapp" id="publicera" type="button">Publicera</button>
    </div>
  </main>
  ${utkast.live ? forklaringsblad(utkastTillAnnons()) : ''}`;
  kopplaForklaring();
  $('#publicera').addEventListener('click', () => {
    const annons = utkastTillAnnons();
    try {
      sparaAnnonser([annons, ...hamtaAnnonser()]);
    } catch {
      alert('Lagringen i webbläsaren är full. Radera gamla testannonser under (i) på startsidan.');
      return;
    }
    utkast = null;
    stoppaKamera();
    visaPublicerad(annons);
  });
}

// Publiceringens ögonblick: märkningen stämplas på första bilden. Sedan visas annonsen som köparen ser den.
function visaPublicerad(annons) {
  app.innerHTML = `<main class="sida publicerad">
    <div class="stampel-ram">
      <div class="bildram"><img src="${annons.bilder[0].data}" alt="">
        ${annons.live ? `<span class="stampel">${markning(annons.tid)}</span>` : ''}</div>
    </div>
    <h1 class="stor-titel" style="text-align: center">${annons.live ? 'Din annons är Fotad live' : 'Din annons är publicerad'}</h1>
    ${annons.live ? '<p class="beloning">Din annons visas före annonser utan märkning, och syns när köpare väljer <strong>Bara Fotad live</strong>.</p>' : ''}
    <p class="lofte" style="text-align: center">${annons.live ? 'Köparen ser att bilderna togs i appen: ' + tidsrad(annons).toLowerCase() + '.' : 'Den har ingen märkning, eftersom bilderna laddades upp.'}</p>
    <div class="handling knappar">
      <a class="knapp" href="#/annons/${annons.id}/ny">Visa annonsen</a>
      <button class="knapp2" id="igen" type="button">Sälj ett till</button>
    </div>
  </main>`;
  $('#igen').addEventListener('click', borjaSalja);
}

/* ---------- 6. Köpflödet ---------- */

// Annonsen som köparen ser den. Bilderna i full bredd, priset störst, sedan märkningen och dess gräns.
function annonsHtml(annons) {
  const antal = annons.bilder.length;
  const bilder = annons.bilder.map((b, i) => {
    const instr = b.instruktion ? textAv(b.instruktion) : null;
    return `<figure class="bild">
      <div class="bildram">
        <img src="${b.data}" alt="Bild ${i + 1} av ${antal}${instr ? ': ' + skydda(instr) : ''}">
        ${annons.live && (instr || b.extra) ? `<figcaption class="pa-bild"><span>${b.extra ? 'Extra bild, fotad live' : 'Instruktion till säljaren'}</span>${instr ? `<strong>${skydda(instr)}</strong>` : ''}</figcaption>` : ''}
      </div>
    </figure>`;
  }).join('');
  const prickar = antal > 1 ? `<div class="prickar" aria-hidden="true">${annons.bilder.map((_, i) => `<span class="${i === 0 ? 'aktiv' : ''}"></span>`).join('')}</div>` : '';
  // Märkningens gräns syns alltid (Höltervennhoff m.fl. 2026). Variant B visar dessutom hela listan direkt.
  const varB = installningar().markning === 'B';
  const markningsdel = annons.live
    ? `<div class="markning-sammanfattning">
        ${markning(annons.tid, { knapp: true })}
        <p>${tidsrad(annons)}. <strong>Intygar inte skicket.</strong></p>
      </div>
      ${varB ? `<div class="grupp forklaring-b">${forklaringsrader(annons.tid, annons)}</div>` : ''}
      <button class="sag-till" type="button" id="sagtill">${IKON_FLAGGA}<span>Visar bilderna något annat än instruktionerna?</span></button>`
    : '<span class="omarkt">Ingen märkning</span><p class="liten">Bilderna laddades upp, så det går inte att se när eller hur de togs.</p>';
  return `
    <div class="galleri" id="galleri">${bilder}</div>
    ${prickar}
    <div class="annons-info">
      <p class="pris">${skydda(annons.pris)} kr</p>
      <h1>${skydda(annons.titel)}</h1>
      <p class="liten">${[annons.storlek && 'Storlek ' + annons.storlek, annons.skick, KATEGORIER[annons.kategori]?.namn].filter(Boolean).map(skydda).join(' · ')}</p>
    </div>
    ${markningsdel}`;
}

// Köparen kan säga till. Bedömningen stannar hos köparen (Wärnestål 2021), men plattformen får en signal.
// I prototypen sparas rapporten bara på enheten.
function sagTillBlad() {
  return `<dialog class="ark" id="sagtillark" aria-labelledby="sagtill-rubrik">
    <form method="dialog" class="ark-inne" id="sagtillform">
      <div class="grabber" aria-hidden="true"></div>
      <header class="topp"><h2 id="sagtill-rubrik">Säg till om annonsen</h2><button class="glasknapp" value="avbryt" aria-label="Stäng">${IKON_STANG}</button></header>
      <p>Vad stämmer inte? Plattformen granskar annonsen. Säljaren ser inte vem som sa till.</p>
      <fieldset>
        <label><input type="radio" name="skal" value="instruktion" required> En bild följer inte instruktionen</label>
        <label><input type="radio" name="skal" value="skarm"> En bild verkar vara ett foto av en skärm</label>
        <label><input type="radio" name="skal" value="annat"> Något annat</label>
      </fieldset>
      <button class="knapp" value="skicka" type="submit">Skicka</button>
    </form>
  </dialog>`;
}

// Bladet som öppnas när köparen trycker på märkningen
function forklaringsblad(annons) {
  return `<dialog class="ark" id="forklaring" aria-label="Vad betyder Fotad live?">
    <div class="ark-inne">
      <div class="grabber" aria-hidden="true"></div>
      <header class="topp"><h2>Vad betyder Fotad live?</h2><button class="glasknapp" data-stang aria-label="Stäng">${IKON_STANG}</button></header>
      <p class="ingress">Bilderna togs i appens kamera, i en följd, ${datumText(annons.tid)}. Märkningen intygar inte skicket.</p>
      <div class="grupp forklaring-b">${forklaringsrader(annons.tid, annons)}</div>
      <p class="liten">Märkningen visar hur bilderna togs, inte vad de visar. Jämför varje bild med instruktionen som står på den.</p>
    </div>
  </dialog>`;
}

// Prickarna under galleriet följer bilden som syns
function kopplaGalleri() {
  const g = $('#galleri'), prickar = document.querySelectorAll('.prickar span');
  if (!g || !prickar.length) return;
  g.addEventListener('scroll', () => {
    const i = Math.round(g.scrollLeft / g.clientWidth);
    prickar.forEach((p, j) => p.classList.toggle('aktiv', i === j));
  }, { passive: true });
}

function kopplaSagTill(annons) {
  const ark = $('#sagtillark');
  if (!ark) return;
  $('#sagtill').addEventListener('click', () => ark.showModal());
  ark.addEventListener('close', () => {
    if (ark.returnValue !== 'skicka') return;
    const val = new FormData($('#sagtillform')).get('skal');
    const rapporter = lasJson('fotadlive.rapporter', []);
    rapporter.push({ annons: annons.id, skal: val, tid: Date.now() });
    localStorage.setItem('fotadlive.rapporter', JSON.stringify(rapporter));
    $('#sagtill').outerHTML = `<p class="tack">${IKON_JA}<span>Tack. Plattformen granskar annonsen.</span></p>`;
  });
}

function kopplaForklaring() {
  const blad = $('#forklaring');
  if (!blad) return;
  document.querySelectorAll('[data-forklara]').forEach(k => k.addEventListener('click', () => blad.showModal()));
  blad.querySelector('[data-stang]').addEventListener('click', () => blad.close());
}

// Exempelannonser utan märkning, så att köparen kan jämföra med och utan Fotad live.
// De sparas inte och kan inte raderas; bilderna är grå platshållare.
let exempelCache = null;
function exempelAnnonser() {
  if (exempelCache) return exempelCache;
  const bild = () => {
    const c = document.createElement('canvas');
    c.width = 480; c.height = 600;
    const g = c.getContext('2d');
    g.fillStyle = '#CFCFCA'; g.fillRect(0, 0, 480, 600);
    return c.toDataURL('image/jpeg', 0.8);
  };
  exempelCache = [
    { id: 'exempel-1', exempel: true, live: false, tid: Date.now(), titel: 'Jeansjacka, storlek M', pris: '300', skick: 'Bra', kategori: 'ytterklader', bilder: [{ data: bild(), instruktion: null }, { data: bild(), instruktion: null }] },
    { id: 'exempel-2', exempel: true, live: false, tid: Date.now(), titel: 'Vinterkängor, storlek 39', pris: '450', skick: 'Mycket bra', kategori: 'skor', bilder: [{ data: bild(), instruktion: null }] }
  ];
  return exempelCache;
}
const allaAnnonser = () => [...hamtaAnnonser(), ...exempelAnnonser()];

// Köp (startsidan): bildrutnät. Märkta annonser visas först, som en belöning för den ärliga säljaren.
let bara_live = false; // filter i Köp
const kort = a => `
  <a class="kort" href="#/annons/${a.id}">
    <span class="kort-bild"><img src="${a.bilder[0]?.data || ''}" alt="">${a.live ? `<span class="markning mini">${IKON_KAMERA}Fotad live</span>` : ''}</span>
    <span class="kort-pris">${skydda(a.pris)} kr</span>
    <span class="kort-titel">${skydda(a.titel)}</span>
    <span class="kort-meta">${[a.storlek && 'Storlek ' + a.storlek, a.skick, a.exempel && 'Exempel'].filter(Boolean).map(skydda).join(' · ')}</span>
  </a>`;
function vyAnnonser() {
  const annonser = allaAnnonser().filter(a => !bara_live || a.live).sort((x, y) => (y.live ? 1 : 0) - (x.live ? 1 : 0));
  app.innerHTML = `<main class="sida med-flikar">
    <header class="topp"></header>
    <h1 class="stor-titel">Köp</h1>
    <div class="segment" role="group" aria-label="Visa annonser">
      <button type="button" class="${bara_live ? '' : 'vald'}" data-filter="alla" aria-pressed="${!bara_live}">Alla</button>
      <button type="button" class="${bara_live ? 'vald' : ''}" data-filter="live" aria-pressed="${bara_live}">Bara Fotad live</button>
    </div>
    ${annonser.length ? `<div class="rutnat">${annonser.map(kort).join('')}</div>` : `<div class="tomt">${IKON_KOP}<p>Inga annonser än</p></div>`}
  </main>
  ${flikrad('kop')}`;
  document.querySelectorAll('[data-filter]').forEach(k => k.addEventListener('click', () => { bara_live = k.dataset.filter === 'live'; visa(); }));
}

// Mina annonser: säljarens egna annonser
function vyMina() {
  const egna = hamtaAnnonser();
  app.innerHTML = `<main class="sida med-flikar">
    <header class="topp"></header>
    <h1 class="stor-titel">Mina annonser</h1>
    ${egna.length ? `<div class="rutnat">${egna.map(kort).join('')}</div>`
      : `<div class="tomt">${IKON_MINA}<p>Du har inga annonser än</p><a class="knapp" href="#/salj">Sälj ett plagg</a></div>`}
  </main>
  ${flikrad('mina')}`;
}

// Ändra en egen annons: texten går att ändra, bilderna inte, så att märkningen förblir sann
function vyAndra(id) {
  const annonser = hamtaAnnonser();
  const annons = annonser.find(a => a.id === id);
  if (!annons) { location.hash = '#/mina'; return; }
  const skick = ['Nyskick', 'Mycket bra', 'Bra', 'Använd'];
  const storlekar = storlekarFor(annons.kategori);
  const knapprad = (namn, val, vald) => val.map(v => `<button type="button" class="val ${vald === v ? 'vald' : ''}" data-${namn}="${v}" aria-pressed="${vald === v}">${v}</button>`).join('');
  app.innerHTML = `<main class="sida">
    <header class="topp"><a href="#/annons/${id}" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a></header>
    <h1 class="stor-titel">Ändra annons</h1>
    <p class="liten">Bilderna kan inte ändras. Då skulle märkningen inte längre stämma. Vill du byta bilder skapar du en ny annons.</p>
    <form id="form" class="form" novalidate>
      <div class="falt"><span class="falt-namn">Storlek</span><div class="valrad ${storlekar.length > 6 ? 'rulla' : ''}">${knapprad('storlek', storlekar, annons.storlek)}</div></div>
      <div class="falt"><span class="falt-namn">Skick</span><div class="valrad delad">${knapprad('skick', skick, annons.skick)}</div></div>
      <div class="grupp">
        <label class="formrad"><span>Pris</span><span class="med-enhet"><input id="pris" inputmode="numeric" maxlength="6" value="${skydda(annons.pris)}"><span>kr</span></span></label>
        <label class="formrad"><span>Titel</span><input id="titel" maxlength="60" value="${skydda(annons.titel)}"></label>
      </div>
      <div class="botten knappar"><button class="knapp" type="submit">Spara</button><button class="knapp2 fara-text" type="button" id="tabort">Ta bort annonsen</button></div>
    </form>
  </main>`;
  ['storlek', 'skick'].forEach(namn => document.querySelectorAll(`[data-${namn}]`).forEach(k => k.addEventListener('click', () => {
    annons[namn] = k.dataset[namn];
    document.querySelectorAll(`[data-${namn}]`).forEach(x => { x.classList.toggle('vald', x === k); x.setAttribute('aria-pressed', x === k); });
  })));
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    annons.titel = $('#titel').value.trim() || annons.titel;
    annons.pris = $('#pris').value.replace(/\D/g, '') || annons.pris;
    sparaAnnonser(annonser);
    location.hash = `#/annons/${id}`;
  });
  $('#tabort').addEventListener('click', () => {
    if (!confirm('Ta bort annonsen? Det går inte att ångra.')) return;
    sparaAnnonser(annonser.filter(a => a.id !== id));
    location.hash = '#/mina';
  });
}

// Köp: en annons
function vyAnnons(id, ny) {
  const annons = allaAnnonser().find(a => a.id === id);
  if (!annons) {
    app.innerHTML = `<main class="sida"><header class="topp"><a href="#/" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a></header><h1 class="stor-titel">Annonsen finns inte</h1></main>`;
    return;
  }
  const egen = !annons.exempel && hamtaAnnonser().some(a => a.id === id);
  const tillbaka = egen ? '#/mina' : '#/';
  app.innerHTML = `<main class="sida annons-sida">
    <header class="topp over-bild"><a href="${tillbaka}" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a>
      ${ny === 'ny' ? '<span class="vy-chip">Publicerad</span>' : egen ? `<a class="vy-chip" href="#/andra/${id}">Ändra</a>` : ''}</header>
    ${annonsHtml(annons)}
  </main>
  ${annons.live ? forklaringsblad(annons) + sagTillBlad() : ''}`;
  kopplaForklaring();
  kopplaGalleri();
  kopplaSagTill(annons);
}

/* ---------- 7. Info och testinställningar ---------- */

// Kort introduktion (vad, för vem, hur man provar) och testinställningar, bakom (i)
function infoark() {
  const inst = installningar();
  const valt = (namn, varde) => inst[namn] === varde ? 'checked' : '';
  return `<dialog id="om" class="ark">
    <form method="dialog" class="ark-inne">
      <div class="grabber" aria-hidden="true"></div>
      <header class="topp"><h2>Om Fotad live</h2><button class="glasknapp" aria-label="Stäng">${IKON_STANG}</button></header>
      <p><strong>Vad:</strong> ett designkoncept där säljaren fotar varan direkt i appen och följer en slumpad instruktion för varje bild. Annonsen märks "Fotad live", och köparen ser instruktionerna och vad märkningen betyder.</p>
      <p><strong>För vem:</strong> privatpersoner som köper och säljer begagnat.</p>
      <p><strong>Så provar du:</strong> tryck på Sälj och Sälj ett plagg, fota ett plagg eller ett par skor du har hemma och publicera. Titta sedan på annonsen under Köp eller Mina annonser. Bäst i Safari på iPhone.</p>
      <p class="liten">Bilderna sparas bara på din telefon. Inga riktiga köp görs.</p>
      <fieldset>
        <legend>Testinställningar: kameravy</legend>
        <label><input type="radio" name="kamera" value="A" ${valt('kamera', 'A')}> A – instruktionen över kamerabilden</label>
        <label><input type="radio" name="kamera" value="B" ${valt('kamera', 'B')}> B – instruktionen före kameran</label>
      </fieldset>
      <fieldset>
        <legend>Testinställningar: märkningen i annonsen</legend>
        <label><input type="radio" name="markning" value="A" ${valt('markning', 'A')}> A – tryck på märkningen för förklaring</label>
        <label><input type="radio" name="markning" value="B" ${valt('markning', 'B')}> B – förklaringen syns i annonsen</label>
      </fieldset>
      <fieldset>
        <legend>Testläge</legend>
        <label><input type="checkbox" id="testlage" ${inst.testlage ? 'checked' : ''}> Hoppa över kameran med testbilder (stäng av före användartester)</label>
      </fieldset>
      <button class="knapp2" id="radera" type="button">Radera all testdata</button>
    </form>
  </dialog>`;
}

function kopplaInfoark() {
  $('#info')?.addEventListener('click', () => $('#om').showModal());
  document.querySelectorAll('#om input[type=radio]').forEach(val => val.addEventListener('change', () => {
    const ny = installningar();
    ny[val.name] = val.value;
    sparaInstallningar(ny);
  }));
  $('#testlage')?.addEventListener('change', e => {
    const ny = installningar();
    ny.testlage = e.target.checked;
    sparaInstallningar(ny);
    $('#om').addEventListener('close', () => visa(), { once: true }); // visa testlägesflaggan när arket stängs
  });
  $('#radera')?.addEventListener('click', () => {
    if (confirm('Radera alla annonser och bilder som sparats på den här enheten?')) {
      localStorage.removeItem(NYCKEL_ANNONSER);
      utkast = null;
      $('#om').close();
      visa();
    }
  });
}

/* ---------- 8. Navigering ---------- */

const VYER = {
  '': vyAnnonser,
  'salj': vyStart,
  'salj/dator': vyDator,
  'salj/kameraintro': vyKameraintro,
  'salj/kamera': vyKamera,
  'salj/granska': vyGranska,
  'salj/nekad': vyNekad,
  'salj/uppgifter': vyUppgifter,
  'salj/forhandsvisa': vyForhandsvisa,
  'annonser': vyAnnonser,
  'mina': vyMina
};

function visa() {
  const delar = location.hash.replace(/^#\/?/, '').split('/');
  const vag = ['annons', 'andra'].includes(delar[0]) ? delar[0] : delar.slice(0, 2).join('/');

  // Kameran stängs så fort man lämnar kameraskärmen
  if (vag !== 'salj/kamera') stoppaKamera();

  // Säljstegen kräver ett påbörjat utkast; annars börjar man om
  if (vag.startsWith('salj/') && !utkast) { location.hash = '#/salj'; return; }
  document.getElementById('avbrytark')?.remove();

  if (vag === 'annons') vyAnnons(delar[1], delar[2]);
  else if (vag === 'andra') vyAndra(delar[1]);
  else (VYER[vag] || vyAnnonser)();
  window.scrollTo(0, 0);
  kompaktRubrik();
}

// Som i iOS: när den stora rubriken scrollas bort visas en liten rubrik i fältet överst
function kompaktRubrik() {
  const rubrik = document.querySelector('.sida > .stor-titel');
  const topp = document.querySelector('.sida > .topp');
  document.body.classList.remove('skrollad');
  if (!rubrik || !topp) return;
  topp.classList.add('klistrad');
  topp.insertAdjacentHTML('beforeend', `<span class="kompakt" aria-hidden="true">${rubrik.textContent}</span>`);
}
window.addEventListener('scroll', () => document.body.classList.toggle('skrollad', window.scrollY > 44), { passive: true });

window.addEventListener('hashchange', visa);
visa();
