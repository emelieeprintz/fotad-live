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
const ANTAL_STEG = 3; // 1 Fota  2 Om varan  3 Publicera (kategorin väljs i kameran efter första bilden)

// Avgränsning: kläder och skor. Sex kategorier täcker alla plagg, så det finns inget val för
// "annat" (allmänna instruktioner vore lättare att fuska med). Instruktionerna skrevs som förslag
// med AI-stöd och valdes ut mot kriterier; appen visar bara den färdiga listan.
// Instruktionerna använder vardagliga ord och säger exakt vad, var och hur – ofta med säljarens
// hand i bilden – så att en färdig bild från nätet sällan passar.

// Första bilden tas innan kategorin är vald: en allmän instruktion som passar alla varor. En av fem slumpas.
const ALLMANNA = ['Lägg varan på golvet och fotografera hela den uppifrån', 'Håll upp varan med en hand så att hela den syns', 'Lägg handen bredvid varan och fotografera båda', 'Fotografera varan från sidan med handen på den', 'Lägg varan på ett bord och fotografera den snett ovanifrån'];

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
  utkast = { kategori: null, instruktioner: [], bilder: [], live: true, titel: '', pris: '', skick: '', omtag: null, visadInstruktion: {}, timer: false };
}
const antalTagna = () => utkast.bilder.filter(Boolean).length;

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
const IKON_JA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Intygar"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const IKON_NEJ = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgba(60,60,67,.6)" stroke-width="2.4" stroke-linecap="round" role="img" aria-label="Intygar inte"><path d="M6 6l12 12M18 6L6 18"/></svg>';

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

// Flikrad längst ned: Sälj och Köp, de två flödena
function flikrad(aktiv) {
  const flik = (namn, href, ikon, text) =>
    `<a class="flik${aktiv === namn ? ' aktiv' : ''}" href="${href}"${aktiv === namn ? ' aria-current="page"' : ''}>${ikon}<span>${text}</span></a>`;
  return `<nav class="flikar" aria-label="Huvudmeny">${flik('salj', '#/', IKON_KAMERA, 'Sälj')}${flik('kop', '#/annonser', IKON_KOP, 'Köp')}</nav>`;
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
const forklaringsrader = tid => `
  <div class="rad">${IKON_JA}<span>Fotad i appens kamera ${datumText(tid)}</span></div>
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

// Startsida (Sälj): en enda huvudhandling, att börja fota. Kategorin väljs först efter
// första bilden, så att flödet följer hur man brukar sälja (bilderna först).
function vyStart() {
  const antal = hamtaAnnonser().length;
  app.innerHTML = `<main class="sida med-flikar">
    <header class="topp">
      ${antal ? `<a class="vy-chip" href="#/annonser">Mina annonser <span class="rakna">${antal}</span></a>` : '<span></span>'}
      <button class="glasknapp" id="info" type="button" aria-label="Om Fotad live">${IKON_INFO}</button></header>
    ${installningar().testlage ? '<p class="testlage-flagga">Testläge på: kameran kan hoppas över. Stäng av under (i) före användartester.</p>' : ''}
    <h1 class="stor-titel">Sälj kläder och skor</h1>
    <p class="lofte">Fota i appen, så ser köparen att bilderna är tagna nu</p>
    <ol class="grupp start-steg">
      <li class="listrad"><span class="steg-nr">1</span><span class="listrad-text"><strong>Fota tre bilder</strong><small>Appen säger vad varje bild ska visa</small></span></li>
      <li class="listrad"><span class="steg-nr">2</span><span class="listrad-text"><strong>Skriv titel och pris</strong></span></li>
      <li class="listrad"><span class="steg-nr">3</span><span class="listrad-text"><strong>Publicera</strong><small class="med-markning">Annonsen märks ${markning(Date.now())}</small></span></li>
    </ol>
    <div class="handling"><button class="knapp" id="borja" type="button">${IKON_KAMERA}Börja fota</button></div>
  </main>
  ${flikrad('salj')}
  ${infoark()}`;
  $('#borja').addEventListener('click', () => {
    nyttUtkast();
    utkast.instruktioner = [blanda(ALLMANNA)[0]]; // bild 2 och 3 får instruktioner när kategorin är vald
    location.hash = '#/salj/kamera';
  });
  kopplaInfoark();
}

// Efter första bilden: vad är det? Kategorin avgör instruktionerna för bild 2 och 3.
function vyKategori() {
  const kort = Object.entries(KATEGORIER).map(([nyckel, k]) => `
    <button class="katval" type="button" data-kategori="${nyckel}" style="--kat: ${KAT_FARG[nyckel]}">
      <span class="katkort-ikon">${KAT_IKON[nyckel]}</span><span class="katval-text"><strong>${k.namn}</strong><small>${k.exempel}</small></span></button>`).join('');
  app.innerHTML = `<main class="kamera">
    <header class="topp">
      <a href="#/" class="glasknapp mork" aria-label="Avbryt">${IKON_STANG}</a>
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
}

// Steg 1: kameran. En slumpad instruktion per bild. Bilden flyger ned till sin plats.
async function vyKamera() {
  if (utkast.bilder[0] && !utkast.kategori && utkast.live) { vyKategori(); return; }
  const forstaSaknade = Array.from({ length: ANTAL_BILDER }, (_, i) => i).find(i => !utkast.bilder[i]);
  const nr = utkast.omtag ?? forstaSaknade; // vilken bild som ska tas (0, 1 eller 2)
  if (nr == null) { location.hash = '#/salj/uppgifter'; return; }
  const variant = installningar().kamera;
  const instr = utkast.instruktioner[nr];
  const tillbaka = utkast.omtag != null ? '#/salj/uppgifter' : '#/';
  const prickar = Array.from({ length: ANTAL_BILDER }, (_, i) => `<span class="prick ${utkast.bilder[i] && i !== nr ? 'klar' : ''} ${i === nr ? 'nu' : ''}"></span>`).join('');

  // Variant B: instruktionen visas först, stort
  if (variant === 'B' && !utkast.visadInstruktion[nr]) {
    app.innerHTML = `<main class="sida">
      ${sidhuvud(tillbaka, 1)}
      <div class="instr-stor">
        <div class="prickar" aria-label="Bild ${nr + 1} av ${ANTAL_BILDER}">${prickar}</div>
        <h1>${skydda(instr)}</h1>
      </div>
      <div class="handling" style="display: flex; justify-content: center">
        <button class="rund-knapp" id="oppna" type="button" aria-label="Öppna kameran">${IKON_KAMERA_STOR}</button>
      </div>
    </main>`;
    $('#oppna').addEventListener('click', () => { utkast.visadInstruktion[nr] = true; visa(); });
    return;
  }

  const tummar = Array.from({ length: ANTAL_BILDER }, (_, i) => utkast.bilder[i] && i !== nr
    ? `<img src="${utkast.bilder[i].data}" alt="" data-tumme="${i}">`
    : `<span class="${i === nr ? 'aktiv' : ''}" data-tumme="${i}"></span>`).join('');
  const instruktionsruta = variant === 'A'
    ? `<div class="instr-kort"><span class="etikett">Bild ${nr + 1} av ${ANTAL_BILDER}</span><strong>${skydda(instr)}</strong></div>`
    : `<div class="instr-chip">${skydda(instr)}</div>`;

  app.innerHTML = `<main class="kamera">
    <header class="topp">
      <a href="${tillbaka}" class="glasknapp mork" aria-label="Stäng kameran">${IKON_STANG}</a>
      <div class="stapel mork" aria-hidden="true" style="flex: 1; margin: 0 8px">${Array.from({ length: ANTAL_STEG }, (_, i) => `<div class="${i < 1 ? 'klar' : ''}"></div>`).join('')}</div>
      <button class="glasknapp mork timer ${utkast.timer ? 'pa' : ''}" id="timer" type="button" aria-pressed="${utkast.timer}" aria-label="Självutlösare, 3 sekunder">${IKON_TIMER}<span>3</span></button>
    </header>
    <div class="sokare" id="sokare" role="button" aria-label="Ta bild: ${skydda(instr)}" tabindex="-1">
      <div class="vantar" id="vantar">${IKON_KAMERA_STOR}<span>Tillåt kameran för att fota live</span></div>
      <video id="video" autoplay playsinline muted></video>
      ${instruktionsruta}
      <div class="mork-varning" id="morkt" hidden>Det är mörkt. Tänd en lampa eller gå närmare ett fönster.</div>
      ${nr === 0 && !utkast.omtag ? '<div class="tryck-tips" id="tips">Tryck var som helst i bilden för att fota</div>' : ''}
      <div class="nedrakning" id="nedrakning" hidden></div>
    </div>
    <div class="kamerarad">
      <div class="tummar">${tummar}</div>
      <button class="avtryckare" id="avtryckare" aria-label="Ta bild: ${skydda(instr)}" type="button" disabled><span></span></button>
      ${installningar().testlage ? '<button class="testknapp" id="testbild" type="button">Testbild</button>' : '<span></span>'}
    </div>
    <div class="fel" id="fel" hidden></div>
  </main>`;

  // Självutlösare: tre sekunder innan bilden tas, så att båda händerna är fria
  $('#timer').addEventListener('click', () => {
    utkast.timer = !utkast.timer;
    $('#timer').classList.toggle('pa', utkast.timer);
    $('#timer').setAttribute('aria-pressed', utkast.timer);
  });

  // Testläge: hoppa över kameran. Kopplas innan kameran startar, så att knappen fungerar även utan kamera.
  $('#testbild')?.addEventListener('click', () => {
    utkast.bilder[nr] = { data: testbild(instr, nr), tid: Date.now(), instruktion: instr };
    const varOmtag = utkast.omtag != null;
    utkast.omtag = null;
    if (varOmtag || antalTagna() >= ANTAL_BILDER) location.hash = '#/salj/uppgifter';
    else visa();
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
    $('#tips')?.remove();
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
  // Hela sökaren fungerar som avtryckare: ett stort mål när ena handen håller i varan
  $('#avtryckare').addEventListener('click', taBild);
  $('#sokare').addEventListener('click', taBild);

  function knapp() {
    const data = tillJpeg(video, video.videoWidth, video.videoHeight);
    utkast.bilder[nr] = { data, tid: Date.now(), instruktion: instr };
    $('#avtryckare').disabled = true;
    $('#sokare').classList.add('blixt');
    const varOmtag = utkast.omtag != null;
    utkast.omtag = null;
    const gaVidare = () => {
      if (varOmtag || antalTagna() >= ANTAL_BILDER) location.hash = '#/salj/uppgifter';
      else visa(); // nästa instruktion, kameran är fortfarande på
    };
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
    ${sidhuvud('#/', 1)}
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

// Steg 2: bilderna och uppgifterna om varan
function vyUppgifter() {
  if (!antalTagna()) { location.hash = '#/salj/kamera'; return; }
  if (utkast.live && (antalTagna() < ANTAL_BILDER || !utkast.kategori)) { location.hash = '#/salj/kamera'; return; }
  const skick = ['Nyskick', 'Mycket bra', 'Bra', 'Använd'];
  const bilder = utkast.bilder.map((b, i) => utkast.live
    ? `<button class="bildval" type="button" data-omtag="${i}" aria-label="Ta om bilden: ${skydda(b.instruktion)}">
         <span class="bildval-ram"><img src="${b.data}" alt=""><span class="omtag-ikon">${IKON_OMTAG}</span></span>
         <span class="bildval-text">${skydda(b.instruktion)}</span></button>`
    : `<div class="bildval"><span class="bildval-ram"><img src="${b.data}" alt="Bild ${i + 1}"></span></div>`).join('');
  app.innerHTML = `<main class="sida">
    ${sidhuvud('#/', 2)}
    <h1 class="stor-titel">Om varan</h1>
    <div class="bildrad">${bilder}</div>
    ${utkast.live ? '' : '<span class="omarkt">Ingen märkning</span>'}
    <form id="form" style="display: flex; flex-direction: column; gap: 16px; flex: 1">
      <div class="grupp">
        <label class="formrad"><span>Titel</span><input id="titel" required maxlength="60" placeholder="Sneakers, storlek 38" value="${skydda(utkast.titel)}"></label>
        <label class="formrad"><span>Pris</span><span class="med-enhet"><input id="pris" required inputmode="numeric" pattern="[0-9]{1,6}" placeholder="0" value="${skydda(utkast.pris)}"><span>kr</span></span></label>
        <label class="formrad"><span>Skick</span><select id="skick" required><option value="">Välj</option>${skick.map(s => `<option ${utkast.skick === s ? 'selected' : ''}>${s}</option>`).join('')}</select>${IKON_CHEVRON}</label>
      </div>
      <div class="botten"><button class="knapp" type="submit" style="width: 100%">${IKON_OGA}Förhandsvisa</button></div>
    </form>
  </main>`;
  // Spara det som skrivits innan säljaren går till kameran för att ta om en bild
  const sparaFalt = () => { utkast.titel = $('#titel').value.trim(); utkast.pris = $('#pris').value.trim(); utkast.skick = $('#skick').value; };
  document.querySelectorAll('[data-omtag]').forEach(knapp => knapp.addEventListener('click', () => {
    sparaFalt();
    utkast.omtag = Number(knapp.dataset.omtag);
    location.hash = '#/salj/kamera';
  }));
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    sparaFalt();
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
    live: utkast.live,
    tid: utkast.bilder[0].tid,
    bilder: utkast.bilder.map(b => ({ data: b.data, instruktion: b.instruktion }))
  };
}

// Steg 3: förhandsvisning och publicering
function vyForhandsvisa() {
  if (!utkast.titel) { location.hash = '#/salj/uppgifter'; return; }
  app.innerHTML = `<main class="sida">
    ${sidhuvud('#/salj/uppgifter', 3, `<span class="vy-chip">${IKON_OGA}Köparens vy</span>`)}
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
    location.hash = `#/annons/${annons.id}/ny`;
  });
}

/* ---------- 6. Köpflödet ---------- */

// Annonsen som köparen ser den: instruktionen vid varje bild och vad märkningen innebär.
function annonsHtml(annons) {
  const antal = annons.bilder.length;
  const bilder = annons.bilder.map((b, i) => {
    const instr = b.instruktion ? textAv(b.instruktion) : null;
    return `<figure class="bild">
      <div class="bildram">
        <img src="${b.data}" alt="Bild ${i + 1} av ${antal}${instr ? ': ' + skydda(instr) : ''}">
        ${annons.live && i === 0 ? markning(annons.tid, { paBild: true, knapp: true }) : ''}
        ${instr ? `<figcaption class="pa-bild"><span>Instruktion till säljaren</span><strong>${skydda(instr)}</strong></figcaption>` : ''}
      </div>
    </figure>`;
  }).join('');
  // Variant B: förklaringen syns direkt. Variant A: tryck på märkningen för att se den.
  const varB = installningar().markning === 'B';
  const forklaring = annons.live
    ? (varB ? `<div class="grupp forklaring-b">${forklaringsrader(annons.tid)}</div>` : '')
    : '<span class="omarkt">Ingen märkning</span>';
  return `
    <div class="galleri">${bilder}</div>
    <div class="annons-info">
      <h1>${skydda(annons.titel)}</h1>
      <p class="pris">${skydda(annons.pris)} kr</p>
      <p class="liten">${[annons.skick, KATEGORIER[annons.kategori]?.namn].filter(Boolean).map(skydda).join(' · ')}</p>
    </div>
    ${forklaring}`;
}

// Bladet som öppnas när köparen trycker på märkningen
function forklaringsblad(annons) {
  return `<dialog class="ark" id="forklaring" aria-label="Vad betyder Fotad live?">
    <div class="ark-inne">
      <div class="grabber" aria-hidden="true"></div>
      <header class="topp"><h2>Vad betyder Fotad live?</h2><button class="glasknapp" data-stang aria-label="Stäng">${IKON_STANG}</button></header>
      <div class="grupp forklaring-b">${forklaringsrader(annons.tid)}</div>
      <p class="liten">Märkningen visar hur bilderna togs, inte vad de visar. Jämför varje bild med instruktionen som står på den.</p>
    </div>
  </dialog>`;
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

// Köp: lista med annonser
function vyAnnonser() {
  const annonser = allaAnnonser();
  const rader = annonser.map(a => `
    <a class="listrad annonsrad" href="#/annons/${a.id}">
      <img src="${a.bilder[0]?.data || ''}" alt="">
      <span class="listrad-text"><strong>${skydda(a.titel)}</strong><small>${skydda(a.pris)} kr · ${skydda(a.skick)}${a.exempel ? ' · Exempel' : ''}</small>
        ${a.live ? markning(a.tid) : '<span class="omarkt">Ingen märkning</span>'}</span>
      ${IKON_CHEVRON}
    </a>`).join('');
  app.innerHTML = `<main class="sida med-flikar">
    <header class="topp"></header>
    <h1 class="stor-titel">Köp</h1>
    ${annonser.length ? `<div class="grupp">${rader}</div>` : `<div class="tomt">${IKON_KOP}<p>Inga annonser än</p></div>`}
  </main>
  ${flikrad('kop')}`;
}

// Köp: en annons
function vyAnnons(id, ny) {
  const annons = allaAnnonser().find(a => a.id === id);
  if (!annons) {
    app.innerHTML = `<main class="sida"><header class="topp"><a href="#/annonser" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a></header><h1 class="stor-titel">Annonsen finns inte</h1></main>`;
    return;
  }
  app.innerHTML = `<main class="sida">
    <header class="topp"><a href="#/annonser" class="glasknapp" aria-label="Tillbaka">${IKON_TILLBAKA}</a>
      ${ny === 'ny' ? '<span class="vy-chip">Publicerad</span>' : ''}</header>
    ${annonsHtml(annons)}
  </main>
  ${annons.live ? forklaringsblad(annons) : ''}`;
  kopplaForklaring();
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
      <p><strong>Så provar du:</strong> tryck på Börja fota, fota ett plagg eller ett par skor du har hemma och publicera. Titta sedan på annonsen under Köp. Bäst i Safari på iPhone.</p>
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
  '': vyStart,
  'salj': vyStart,
  'salj/kamera': vyKamera,
  'salj/nekad': vyNekad,
  'salj/uppgifter': vyUppgifter,
  'salj/forhandsvisa': vyForhandsvisa,
  'annonser': vyAnnonser
};

function visa() {
  const delar = location.hash.replace(/^#\/?/, '').split('/');
  const vag = delar[0] === 'annons' ? 'annons' : delar.slice(0, 2).join('/');

  // Kameran stängs så fort man lämnar kameraskärmen
  if (vag !== 'salj/kamera') stoppaKamera();

  // Säljstegen kräver ett påbörjat utkast; annars börjar man om
  if (vag.startsWith('salj/') && !utkast) { location.hash = '#/'; return; }

  if (vag === 'annons') vyAnnons(delar[1], delar[2]);
  else (VYER[vag] || vyStart)();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', visa);
visa();
