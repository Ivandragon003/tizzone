import { TAGLI, COTTURE, CARTA, CHIUSO } from './dati.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, p = {}, ...f) => { const n = Object.assign(document.createElement(t), p); n.append(...f); return n; };
const fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const euro = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' }).format(n);
const num = (n) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });
let scena = null, taglio = 'tomahawk';

/* ---------- navigazione ---------- */
const apri = $('.apri-nav'), nav = $('#nav'), chiudi = () => { nav.classList.remove('aperta'); apri.setAttribute('aria-expanded', 'false'); };
apri.addEventListener('click', () => apri.setAttribute('aria-expanded', nav.classList.toggle('aperta')));
nav.addEventListener('click', (e) => e.target.closest('a') && chiudi());
addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('aperta')) { chiudi(); apri.focus(); } });

/* ---------- tagli ---------- */
const video = $('#video'), filmato = $('#filmato'), guarda = $('#guarda');
function mostraVideo(si) {
  guarda.setAttribute('aria-pressed', si); guarda.textContent = si ? 'Torna al 3D' : 'Guarda il video sulla brace'; filmato.classList.toggle('visibile', si); $('#tagli').classList.toggle('in-video', si);
  if (si) { const src = `video/${taglio}.mp4`; if (!video.src.endsWith(src)) { video.poster = `img/${taglio}.webp`; video.src = src; } video.play().catch(() => {}); } else video.pause();
}
function fotoFerma() { $('#fermo-tel')?.remove(); $('#fermo').src = `img/${taglio}.webp`; }
function scegli(n) {
  taglio = n; const t = TAGLI[n]; $('#taglio-testo').textContent = t.testo; $('#taglio-prezzo').textContent = `${euro(t.peso * t.kg)}`;
  $('#taglio-dati').textContent = `${num(t.peso)} kg a ${t.kg} € al chilo, per ${t.persone}`;
  if ($('#fuoco').classList.contains('senza3d')) fotoFerma(); guarda.hidden = !t.video; if (!t.video && filmato.classList.contains('visibile')) mostraVideo(false); scena?.scegli(n); if (filmato.classList.contains('visibile')) mostraVideo(true); consiglio();
}
$('#scelta').append(...Object.entries(TAGLI).map(([k, t], i) => { const r = el('input', { type: 'radio', name: 'taglio', value: k, checked: !i }); r.addEventListener('change', () => scegli(k)); return el('label', {}, r, el('span', { textContent: t.nome })); }));
guarda.addEventListener('click', () => mostraVideo(guarda.getAttribute('aria-pressed') !== 'true'));
new IntersectionObserver(([e]) => { if (!e.isIntersecting && filmato.classList.contains('visibile')) mostraVideo(false); }, { threshold: .15 }).observe($('#tagli'));
$('#soffia').addEventListener('click', () => scena?.soffia());

/* ---------- cottura ---------- */
const cuore = $('#cuore');
function cuoci() {
  const t = +cuore.value, c = COTTURE.find((x) => t <= x.t); $('#gradi').textContent = `${t}°`; $('#cottura-nome').textContent = c.nome; $('#cottura-testo').textContent = c.testo;
  cuore.setAttribute('aria-valuetext', `${t} gradi, ${c.nome}`); cuore.style.setProperty('--p', `${(t - 44) / 30 * 100}%`); scena?.cuore(t);
}
function consiglio() { const t = TAGLI[taglio], b = $('#consigliata'); b.hidden = t.cottura > 74; b.textContent = `Per ${taglio === 'tomahawk' ? 'il tomahawk' : `la ${taglio}`} consigliamo ${t.cottura}°`; }
$('#consigliata').addEventListener('click', () => { cuore.value = TAGLI[taglio].cottura; cuoci(); }); cuore.addEventListener('input', cuoci);
scegli('tomahawk'); cuoci();

/* ---------- la scena segue lo scroll ---------- */
const scene = ['apertura', 'brace', 'tagli', 'cottura'].map((i) => $('#' + i));
function scorri() {
  const y = scrollY, cime = scene.map((s) => s.offsetTop); let i = 0; while (i < 2 && y >= cime[i + 1]) i++;
  const k = Math.min(1, Math.max(0, (y - cime[i]) / (cime[i + 1] - cime[i]))); scena?.scorri(i + Math.min(1, Math.max(0, (k - .12) / .76)));
}
addEventListener('scroll', scorri, { passive: true }); addEventListener('resize', scorri);
if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', (e) => scena?.mouse(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });
for (const p of $$('.presa')) {
  let x = 0, y = 0, su = false; // sul telefono il gesto verticale resta allo scroll (touch-action: pan-y)
  p.addEventListener('pointerdown', (e) => { su = true; x = e.clientX; y = e.clientY; p.setPointerCapture(e.pointerId); scena?.prendi(); document.body.classList.add('girata'); });
  p.addEventListener('pointermove', (e) => { if (!su) return; scena?.muovi(e.clientX - x, e.pointerType === 'touch' ? 0 : e.clientY - y); x = e.clientX; y = e.clientY; });
  for (const f of ['pointerup', 'pointercancel']) p.addEventListener(f, () => { su = false; scena?.lascia(); });
  p.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (d) { e.preventDefault(); scena?.muovi(...d); } });
}
(async () => {
  const carico = $('#carico');
  try {
    const { creaScena } = await import('./scena.js');
    scena = await creaScena($('#scena'), { fermo, avanza: (k) => { carico.textContent = `Accendo la brace, ${Math.round(k * 100)}%`; } });
    scena.scegli(taglio); scena.cuore(+cuore.value); scorri(); scena.salta(); $('#fuoco').classList.add('viva'); carico.textContent = '';
    new IntersectionObserver(([e]) => scena.accendi(e.isIntersecting)).observe($('#fuoco')); window.__scena = scena;
  } catch (e) { console.warn('3D non disponibile:', e.message); carico.textContent = 'Il 3D non parte su questo dispositivo: vedi le immagini.'; $('#fuoco').classList.add('senza3d'); fotoFerma(); }
})();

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
