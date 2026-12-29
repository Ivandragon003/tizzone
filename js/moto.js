// Movimento: GSAP + Lenis. Senza librerie, o con "riduci movimento", la pagina resta ferma e completa.
const tutti = (s) => [...document.querySelectorAll(s)];
if (!document.documentElement.classList.contains('gs') || !window.gsap || !window.Lenis) document.documentElement.classList.remove('gs');
else {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  const lenis = new Lenis({ lerp: .1, anchors: { offset: -60 } }); lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); window.__lenis = lenis;
  document.fonts.ready.then(() => {
    const n = SplitText.create('h1', { type: 'words', mask: 'words', wordsClass: 'parola' });
    gsap.timeline().from('.apertura .fondo', { scale: 1.22, duration: 2.6, ease: 'expo.out' }, 0).from(n.words, { yPercent: 112, duration: 1.2, stagger: .13, ease: 'expo.out' }, .15).from('.apertura p, .azioni > *', { y: 30, autoAlpha: 0, duration: .9, stagger: .1, ease: 'power3.out', clearProps: 'all' }, .8);
    gsap.to('.apertura .testo', { yPercent: -40, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.apertura', start: '35% top', end: 'bottom 30%', scrub: true } });
    gsap.from('.scelta label', { x: -70, opacity: 0, duration: 1, stagger: .09, ease: 'expo.out', scrollTrigger: { trigger: '.carne', start: 'top 55%', once: true } });
    gsap.fromTo('.sala img', { yPercent: -7, scale: 1.16 }, { yPercent: 7, scale: 1.16, ease: 'none', scrollTrigger: { trigger: '.sala', scrub: true } });
    // titoli: riga per riga da sotto una maschera
    tutti('main h2:not(#t2)').forEach((h) => SplitText.create(h, { type: 'lines', mask: 'lines', linesClass: 'linea', autoSplit: true, onSplit: (s) => gsap.from(s.lines, { yPercent: 115, duration: 1.1, stagger: .1, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 88%', once: true } }) }));
    // foto: si aprono come una tenda
    tutti('.tenda').forEach((f) => gsap.timeline({ scrollTrigger: { trigger: f, start: 'top 78%', once: true } }).fromTo(f, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.4, ease: 'expo.inOut', clearProps: 'clipPath' }).from(f.firstElementChild, { scale: 1.35, duration: 1.8, ease: 'expo.out' }, .2));
    ScrollTrigger.refresh();
  });
}
