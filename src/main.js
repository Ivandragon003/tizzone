import { TAGLI, COTTURE, CARTA, CHIUSO } from './dati.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, p = {}, ...f) => { const n = Object.assign(document.createElement(t), p); n.append(...f); return n; };
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const euro = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(n);
const num = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
let brucia = null, taglio = 'tomahawk';
const stretto = matchMedia('(max-width: 819px)');

/* ---------- navigazione ---------- */
const apri = $('.apri-nav'), nav = $('#nav'), chiudi = () => { nav.classList.remove('aperta'); apri.setAttribute('aria-expanded', 'false'); };
apri.addEventListener('click', () => apri.setAttribute('aria-expanded', nav.classList.toggle('aperta')));
nav.addEventListener('click', (e) => e.target.closest('a') && chiudi());
addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('aperta')) { chiudi(); apri.focus(); } });

/* ---------- video: partono solo quando si vedono ---------- */
if (fermo) $$('[data-video]').forEach((v) => { v.removeAttribute('autoplay'); v.pause(); });
else { const occhio = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause())), { rootMargin: '15% 0px' }); $$('[data-video]').forEach((v) => occhio.observe(v)); }

/* ---------- tagli: una foto brucia e lascia il posto all'altra ---------- */
const fotoDi = (n) => { const i = +stretto.matches, t = TAGLI[n]; return [`foto/${t.foto[i]}${stretto.matches ? '-m' : ''}.webp`, t.fuoco[i]]; };
function scegli(n) {
  taglio = n; const t = TAGLI[n]; $('#taglio-testo').textContent = t.testo; $('#taglio-prezzo').textContent = euro(t.peso * t.kg);
  $('#taglio-dati').textContent = `${num(t.peso)} kg a ${t.kg} € al chilo, per ${t.persone}`;
  if (brucia) brucia.mostra(...fotoDi(n)); else { $('#fermo-tel').srcset = `foto/${t.foto[1]}-m.webp`; $('#fermo').src = `foto/${t.foto[0]}.webp`; } consiglio();
}
$('#scelta').append(...Object.entries(TAGLI).map(([k, t], i) => { const r = el('input', { type: 'radio', name: 'taglio', value: k, checked: !i }); r.addEventListener('change', () => scegli(k)); return el('label', {}, r, el('span', { textContent: t.nome })); }));
new IntersectionObserver(async ([e], oss) => {
  if (!e.isIntersecting) return; oss.disconnect();
  try {
    const { creaBrucia } = await import('./brucia.js'); const b = creaBrucia($('#fuoco'), { fermo }); await b.mostra(...fotoDi(taglio)); brucia = b; b.accendi(true); $('#tagli').classList.add('viva'); window.__brucia = b;
    new IntersectionObserver(([x]) => b.accendi(x.isIntersecting)).observe($('#tagli')); stretto.addEventListener('change', () => b.mostra(...fotoDi(taglio))); for (const n of Object.keys(TAGLI)) await b.prepara(...fotoDi(n));
  } catch (x) { console.warn('Effetto non disponibile:', x.message); }
}, { rootMargin: '60%' }).observe($('#tagli'));

/* ---------- cottura ---------- */
const cuore = $('#cuore'), sfuma = (a, b, v) => Math.min(1, Math.max(0, (v - a) / (b - a)));
function cuoci() {
  const t = +cuore.value, c = COTTURE.find((x) => t <= x.t); $('#gradi').textContent = `${t}°`; $('#cottura-nome').textContent = c.nome; $('#cottura-testo').textContent = c.testo;
  $('#c-sangue').style.opacity = 1 - sfuma(48, 59, t); $('#c-ben').style.opacity = sfuma(60, 70, t); cuore.setAttribute('aria-valuetext', `${t} gradi, ${c.nome}`);
}
function consiglio() { const t = TAGLI[taglio], b = $('#consigliata'); b.hidden = t.cottura > 72; b.textContent = `Per ${taglio === 'tomahawk' ? 'il tomahawk' : `la ${taglio}`} consigliamo ${t.cottura}°`; }
$('#consigliata').addEventListener('click', () => { cuore.value = TAGLI[taglio].cottura; cuoci(); }); cuore.addEventListener('input', cuoci);
scegli('tomahawk'); cuoci();

/* ---------- quanta ne serve ---------- */
let persone = 4, ordine = '';
function spesa() {
  const fame = +$('input[name=fame]:checked').value, meta = persone * fame / 1000, k = Object.keys(TAGLI), n = Math.ceil(meta / .8); let best = null;
  for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) for (let c = 0; a + b + c <= n; c++) for (let d = 0; a + b + c + d <= n; d++) {
    const q = [a, b, c, d], kg = q.reduce((s, v, i) => s + v * TAGLI[k[i]].peso, 0), in_piu = kg - meta; if (in_piu < -.051 || !kg) continue;
    const voto = Math.abs(in_piu) * 4 - q.filter(Boolean).length * .5 + Math.max(...q) * .2; if (!best || voto < best.voto) best = { voto, q, kg };
  }
  const tot = best.q.reduce((s, v, i) => s + v * Math.round(TAGLI[k[i]].peso * TAGLI[k[i]].kg), 0);
  ordine = best.q.flatMap((v, i) => v ? [`${v} × ${TAGLI[k[i]].nome}`] : []).join(', '); $('#kg').textContent = `${num(best.kg)} kg`; $('#persone').textContent = persone; $('[data-passo="-1"]').disabled = persone === 1; $('[data-passo="1"]').disabled = persone === 10;
  $('#spesa').replaceChildren(...best.q.flatMap((v, i) => v ? [el('li', {}, el('span', { textContent: `${v} × ${TAGLI[k[i]].nome}` }), el('span', { textContent: euro(v * Math.round(TAGLI[k[i]].peso * TAGLI[k[i]].kg)) }))] : []));
  $('#spesa-tot').textContent = `${euro(tot)} in tutto, circa ${euro(tot / persone)} a testa`; $('#riassunto').textContent = `Per ora siete in ${persone}${persone === 1 ? ' (tu)' : ''}, con circa ${num(best.kg)} kg di carne. Puoi cambiare idea al tavolo.`;
}
$$('[data-passo]').forEach((b) => b.addEventListener('click', () => { persone = Math.min(10, Math.max(1, persone + +b.dataset.passo)); spesa(); })); $$('input[name=fame]').forEach((r) => r.addEventListener('change', spesa)); spesa();

/* ---------- curva del calore ---------- */
{
  const P = [[17, 20], [17.4, 210], [18, 520], [18.6, 470], [19.5, 325], [20.5, 305], [22, 270], [23, 165], [24, 90]], X = (h) => 60 + (h - 17) / 7 * 1080, Y = (t) => 370 - t / 560 * 320, q = P.map(([h, t]) => [X(h), Y(t)]);
  let d = `M${q[0]}`; for (let i = 0; i < q.length - 1; i++) { const [a, b, c, e] = [q[Math.max(0, i - 1)], q[i], q[i + 1], q[Math.min(q.length - 1, i + 2)]]; d += `C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c}`; }
  $('#curva').innerHTML = `<rect x="${X(19.5)}" y="30" width="${X(22) - X(19.5)}" height="340" class="fascia"/><path d="${d}L${X(24)},370L${X(17)},370Z" class="area"/><path d="${d}" class="linea"/><path d="M60 370H1140" class="asse"/>
    ${[17, 18, 19, 20, 21, 22, 23, 24].map((h) => `<text x="${X(h)}" y="404" text-anchor="middle" class="ora">${h}</text>`).join('')}
    <g class="etichette"><text x="${X(18) - 40}" y="${Y(520) - 20}">520°, fiamma viva</text><text x="${X(20.75)}" y="${Y(305) - 24}" text-anchor="middle">300°, si cuoce</text><text x="${X(24)}" y="${Y(90) - 84}" text-anchor="end">90°, cenere</text></g>`;
}
/* ---------- carta ---------- */
$('#voci').append(...CARTA.map(([g, v]) => el('section', {}, el('h3', { textContent: g }), el('ul', {}, ...v.map(([n, d, p]) => el('li', {}, el('strong', { textContent: n }), el('span', { textContent: `${p} €` }), el('p', { textContent: d })))))));

/* ---------- prenota ---------- */
{
  const f = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((p) => [p.type, p.value]));
  const oggi = `${f.year}-${f.month}-${f.day}`, piu = (iso, n) => { const d = new Date(iso + 'T12:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }, giorno = (iso) => new Date(iso + 'T12:00Z').getUTCDay();
  const data = $('#data'), ora = $('#orario'), nome = $('#nome'), err = $('#err'); let d0 = +f.hour >= 19 ? piu(oggi, 1) : oggi; if (giorno(d0) === CHIUSO) d0 = piu(d0, 1); data.min = d0; data.max = piu(oggi, 60); data.value = d0;
  ora.append(...['19:30', '20:00', '20:30', '21:00', '21:30', '22:00'].map((t) => el('option', { textContent: t }))); ora.value = '20:30';
  $('#modulo').addEventListener('submit', (e) => {
    e.preventDefault(); const cattivo = !data.value || data.value < data.min || data.value > data.max ? 'Scegli un giorno nei prossimi due mesi.' : giorno(data.value) === CHIUSO ? 'Il martedì siamo chiusi. Scegli un altro giorno.' : '';
    err.textContent = cattivo || (nome.value.trim() ? '' : 'Scrivi un nome per il tavolo.'); nome.setAttribute('aria-invalid', !cattivo && !!err.textContent); data.setAttribute('aria-invalid', !!cattivo); if (err.textContent) return (cattivo ? data : nome).focus();
    const c = $('#conferma'), b = el('button', { type: 'button', className: 'testuale', textContent: 'Cambia' }); b.addEventListener('click', () => { c.hidden = true; $('#modulo').hidden = false; data.focus(); }); const g = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(data.value + 'T12:00Z'));
    c.replaceChildren(el('h3', { textContent: `${g[0].toUpperCase() + g.slice(1)}, ${ora.value}` }), el('p', { textContent: `Tavolo per ${persone} a nome ${nome.value.trim()}. Carne prevista: ${ordine}. La cottura la scegli al tavolo.` }), el('p', { textContent: 'È una prova: nessuno ha ricevuto la richiesta.' }), b); $('#modulo').hidden = true; c.hidden = false; c.focus();
  });
}
