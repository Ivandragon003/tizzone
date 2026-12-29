import { TAGLI } from './dati.js';
// Navigazione su telefono e prenotazione di prova. Non parte nessun dato.
const $ = (s) => document.querySelector(s);
const apri = $('.apri-nav'), nav = $('#nav'), mostra = (v) => { nav.classList.toggle('aperta', v); apri.setAttribute('aria-expanded', v); };
apri.addEventListener('click', () => mostra(!nav.classList.contains('aperta')));
nav.addEventListener('click', (e) => e.target.closest('a') && mostra(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('aperta')) { mostra(false); apri.focus(); } });

const CHIUSO = 2, NOME_CHIUSO = 'martedì';
const oggi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
const piu = (iso, n) => { const d = new Date(iso + 'T12:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const giorno = (iso) => new Date(iso + 'T12:00Z').getUTCDay();
const f = $('#modulo'), data = f.elements.giorno, nome = f.elements.nome, err = $('#errore'), fatto = $('#fatto');
data.min = piu(oggi, 1); data.max = piu(oggi, 60); data.value = giorno(data.min) === CHIUSO ? piu(data.min, 1) : data.min;
f.addEventListener('submit', (e) => {
  e.preventDefault();
  const male = !data.value || data.value < data.min || data.value > data.max ? [data, 'Scegli un giorno da domani in poi, entro due mesi.'] : giorno(data.value) === CHIUSO ? [data, `Il ${NOME_CHIUSO} siamo chiusi. Scegli un altro giorno.`] : !nome.value.trim() ? [nome, 'Scrivi il nome per il tavolo.'] : null;
  for (const c of [data, nome]) c.setAttribute('aria-invalid', male?.[0] === c);
  err.textContent = male ? male[1] : ''; if (male) return male[0].focus();
  const g = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(data.value + 'T12:00Z'));
  $('#riepilogo').textContent = `${g[0].toUpperCase()}${g.slice(1)} alle ${f.elements.ora.value}, tavolo per ${f.elements.persone.value} a nome ${nome.value.trim()}.`;
  f.hidden = true; fatto.hidden = false; fatto.focus();
});
$('#cambia').addEventListener('click', () => { fatto.hidden = true; f.hidden = false; data.focus(); });

/* i video partono solo quando si vedono */
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches, video = [...document.querySelectorAll('[data-video]')];
if (fermo) video.forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
let fermato = fermo; $('#ferma').hidden = fermo;
$('#ferma').addEventListener('click', () => { fermato = !fermato; $('#ferma').textContent = fermato ? 'Avvia il video' : 'Ferma il video'; video.forEach((v) => (fermato ? v.pause() : v.play().catch(() => {}))); });
if (!fermo) { const occhio = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting && !fermato ? e.target.play().catch(() => {}) : e.target.pause()))); video.forEach((v) => occhio.observe(v)); }

/* la carne: cambiando taglio la foto brucia e scopre la successiva */
const stretto = matchMedia('(max-width: 819px)'); let brucia = null, taglio = 'tomahawk';
const fotoDi = (n) => { const i = +stretto.matches; return [`foto/${TAGLI[n].foto[i]}${i ? '-m' : ''}.webp`, TAGLI[n].fuoco[i]]; };
function scegli(n) {
  taglio = n; const t = TAGLI[n]; $('#taglio-testo').textContent = t.testo; $('#taglio-prezzo').textContent = t.prezzo;
  if (brucia) brucia.mostra(...fotoDi(n)); else { $('#fermo-tel').srcset = `foto/${t.foto[1]}-m.webp`; $('#fermo').src = `foto/${t.foto[0]}.webp`; }
}
for (const [k, t] of Object.entries(TAGLI)) {
  const l = document.createElement('label'), r = document.createElement('input'), s = document.createElement('span');
  Object.assign(r, { type: 'radio', name: 'taglio', value: k, checked: k === taglio }); r.addEventListener('change', () => scegli(k)); s.textContent = t.nome; l.append(r, s); $('#scelta').append(l);
}
scegli(taglio);
new IntersectionObserver(async ([e], oss) => {
  if (!e.isIntersecting) return; oss.disconnect();
  try {
    const { creaBrucia } = await import('./brucia.js'), b = creaBrucia($('#fuoco'), { fermo }); await b.mostra(...fotoDi(taglio)); brucia = b; b.mostra(...fotoDi(taglio)); b.accendi(true); $('#carne').classList.add('viva'); window.__brucia = b;
    new IntersectionObserver(([x]) => b.accendi(x.isIntersecting)).observe($('#carne')); stretto.addEventListener('change', () => b.mostra(...fotoDi(taglio))); for (const n in TAGLI) await b.prepara(...fotoDi(n));
  } catch (x) { console.warn('Effetto non disponibile:', x.message); }
}, { rootMargin: '60%' }).observe($('#carne'));
