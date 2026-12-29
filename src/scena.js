import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const SPESS = { tomahawk: .34, fiorentina: .30, picanha: .33, costine: .20 };
const RIPOSO = { tomahawk: .10, fiorentina: -.2, picanha: .35, costine: .16 }; // come sta sulla griglia
const CENTRO = { tomahawk: .38, fiorentina: -.1, picanha: 0, costine: 0 };      // baricentro in x
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, liscio = (t) => t * t * (3 - 2 * t);

/* Il rumore si calcola una volta sola: un cubo 64x64x64 che si ripete, con il valore in R e la pendenza in GBA.
   Nello shader resta una lettura di texture al posto di decine di operazioni, e la pendenza da' un rilievo senza quadretti. */
function cuboRumore() {
  const N = 64, v = new Float32Array(N ** 3), out = new Uint8Array(N ** 3 * 4); let seme = 11; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647; const sm = new Float32Array(N);
  for (const [c, peso] of [[4, .5], [8, .27], [16, .15], [32, .08]]) {
    const g = Float32Array.from({ length: c ** 3 }, caso), k = c / N, G = (x, y, z) => g[(x % c) + (y % c) * c + (z % c) * c * c];
    for (let i = 0; i < N; i++) { const f = (i * k) % 1; sm[i] = f * f * (3 - 2 * f); }
    for (let z = 0, q = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, q++) {
      const X = x * k | 0, Y = y * k | 0, Z = z * k | 0, a = sm[x], b = sm[y], d = sm[z];
      const l = (Yy, Zz) => G(X, Yy, Zz) * (1 - a) + G(X + 1, Yy, Zz) * a;
      v[q] += peso * ((l(Y, Z) * (1 - b) + l(Y + 1, Z) * b) * (1 - d) + (l(Y, Z + 1) * (1 - b) + l(Y + 1, Z + 1) * b) * d);
    }
  }
  const at = (x, y, z) => v[(x & 63) + (y & 63) * N + (z & 63) * N * N], u8 = (t) => Math.max(0, Math.min(255, Math.round(t * 255)));
  for (let z = 0, q = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, q += 4) { out[q] = u8(at(x, y, z)); out[q + 1] = u8((at(x + 1, y, z) - at(x - 1, y, z)) * 2.5 + .5); out[q + 2] = u8((at(x, y + 1, z) - at(x, y - 1, z)) * 2.5 + .5); out[q + 3] = u8((at(x, y, z + 1) - at(x, y, z - 1)) * 2.5 + .5); }
  const t = new THREE.Data3DTexture(out, N, N, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
const RUMORE = /* glsl */`
precision highp sampler3D; uniform sampler3D N3;
float fbm(vec3 p){ return texture(N3, p * .25).r; }
float vn(vec3 p){ return texture(N3, p * .125).r; }`;

/* Le pose della camera. Ogni sezione della pagina ne ha una, lo scroll passa dall'una all'altra.
   p camera, t bersaglio, alza: quota del taglio, gira: quanto e' in posa da vetrina, spost: soggetto fuori centro (quota di schermo). */
const POSE = {
  pc: {
    apertura: { p: [1.0, 3.7, 5.6], t: [.45, .1, -.1], alza: 0, gira: 0, sx: .275, sy: .03 },
    brace: { p: [-1.5, -.52, 4.3], t: [.3, -.86, -1.0], alza: 0, gira: 0, sx: .16, sy: 0 },
    tagli: { p: [0, 6.6, 6.3], t: [0, 4.6, 0], alza: 4.6, gira: 1, sx: .19, sy: 0 },
    cottura: { p: [0, 4.95, 5.7], t: [0, 4.6, 0], alza: 9.5, gira: 1, sx: .19, sy: 0 },
  },
  tel: {
    apertura: { p: [.5, 7.6, 8.4], t: [.36, .1, 0], alza: 0, gira: 0, sx: 0, sy: .19 },
    brace: { p: [-.8, -.50, 4.8], t: [.1, -.9, -1.0], alza: 0, gira: 0, sx: 0, sy: -.12 },
    tagli: { p: [0, 8.4, 10.7], t: [0, 4.6, 0], alza: 4.6, gira: 1, sx: 0, sy: -.20 },
    cottura: { p: [0, 5.0, 11.6], t: [0, 4.6, 0], alza: 9.5, gira: 1, sx: 0, sy: -.20 },
  },
};
const ORDINE = ['apertura', 'brace', 'tagli', 'cottura'];

export async function creaScena(canvas, { fermo = false, avanza = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .92;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0705); scene.fog = new THREE.Fog(0x0b0705, 7, 15);
  const camera = new THREE.PerspectiveCamera(36, 1, .05, 40);
  const tempo = { value: 0 }, N3 = { value: cuboRumore() };

  // ambiente per i riflessi: una stanza buia con tre finestre calde
  {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x0a0605);
    const lam = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    lam(4, 2.4, -4, 6, -5, 0xffe2c4, 9); lam(2, 4, 7, 3, -1, 0xff9c55, 5); lam(6, 2, 1, 5, 7, 0xffd9b8, 2.2); lam(12, 12, 0, -6, 0, 0xff4a10, 1.1);
    const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromScene(s, .03).texture; g.dispose();
  }
  const chiave = new THREE.DirectionalLight(0xffe3c6, 2.6); chiave.position.set(-3, 6, -3.4); scene.add(chiave, chiave.target);
  const fronte = new THREE.DirectionalLight(0xffcfa6, .7); fronte.position.set(2, 4, 6); scene.add(fronte, fronte.target);
  const fuoco = new THREE.PointLight(0xff4a12, 20, 12, 1.7); fuoco.position.set(.4, -1.0, .6); scene.add(fuoco);
  const lato = new THREE.PointLight(0xff6a22, 12, 9, 1.8); lato.position.set(-2.6, -.7, -1.8); scene.add(lato);

  // ---- caricamento
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); const nomi = ['tomahawk', 'fiorentina', 'picanha', 'costine', 'fetta', 'brace']; let fatti = 0;
  const carica = (n) => loader.loadAsync(`modelli/${n}.glb`).then((g) => { avanza(++fatti / (nomi.length + 1)); return g.scene; });
  const mask = new THREE.TextureLoader().loadAsync('img/fetta.webp').then((t) => { avanza(++fatti / (nomi.length + 1)); return t; });
  const [mTom, mFio, mPic, mCos, mFet, mBra, tMask] = await Promise.all([...nomi.map(carica), mask]);

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const prepara = (g) => g.traverse((o) => {
    if (!o.isMesh) return; o.frustumCulled = false; const m = o.material;
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]) m[k].anisotropy = aniso;
    m.envMapIntensity = 1.15; if (/Carne/.test(m.name)) { m.normalScale?.setScalar(1.25); }
  });

  const perno = new THREE.Group(); scene.add(perno); const tagli = {};
  for (const [n, g] of Object.entries({ tomahawk: mTom, fiorentina: mFio, picanha: mPic, costine: mCos })) { prepara(g); const w = new THREE.Group(); g.position.x = -CENTRO[n]; w.add(g); w.visible = false; perno.add(w); tagli[n] = w; }

  // ---- la fetta: il colore dell'interno dipende dalla temperatura al cuore
  prepara(mFet); const cuore = { value: 54 }; tMask.colorSpace = THREE.NoColorSpace; tMask.anisotropy = aniso;
  const fetta = new THREE.Group(); mFet.rotation.x = Math.PI / 2; fetta.add(mFet); fetta.scale.set(.92, 1.3, 1.25); scene.add(fetta);
  mFet.traverse((o) => {
    if (!o.isMesh) return;
    o.updateWorldMatrix(true, false); const m = o.material = o.material.clone(); const giu = new THREE.Matrix4().copy(o.matrix); // posizioni quantizzate: si riportano in unita' vere
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { N3, uCuore: cuore, uMask: { value: tMask }, uGiu: { value: giu } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uGiu; varying vec3 vP; varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (uGiu * vec4(position, 1.)).xyz; vNo = normalize(mat3(uGiu) * normal);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uCuore; uniform sampler2D uMask; varying vec3 vP; varying vec3 vNo; float gFaccia;${RUMORE}
        vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
        vec3 carne(float t){
          vec3 c = lin(vec3(.40,.055,.115));
          c = mix(c, lin(vec3(.66,.085,.12)), smoothstep(43., 50., t)); c = mix(c, lin(vec3(.80,.25,.24)), smoothstep(50., 56., t));
          c = mix(c, lin(vec3(.84,.47,.41)), smoothstep(56., 61., t)); c = mix(c, lin(vec3(.72,.53,.43)), smoothstep(61., 67., t));
          c = mix(c, lin(vec3(.55,.40,.30)), smoothstep(67., 76., t)); c = mix(c, lin(vec3(.36,.20,.115)), smoothstep(80., 104., t)); return mix(c, lin(vec3(.13,.05,.025)), smoothstep(106., 128., t)); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 fu = vec2(vP.x, -vP.z) / 5.2 + .5; vec3 mk = texture2D(uMask, fu).rgb; gFaccia = smoothstep(.80, .93, abs(vNo.y)) * smoothstep(.0, .02, mk.b);
          float fib = fbm(vec3(vP.x * 5., vP.z * 17., 2.)), gr = vn(vec3(vP.xz * 46., 1.));
          float d = max(0., mk.b + (fib - .5) * .13); float T = uCuore + (168. - uCuore) * exp(-d * mix(8.2, 5.6, smoothstep(46., 72., uCuore)));
          float tr2 = fbm(vec3(vP.x * 2.2, vP.z * 34., 9.)); vec3 ca = carne(T) * (.42 + .62 * fib + .46 * tr2 + .20 * gr);
          vec3 fat = mix(lin(vec3(.93,.80,.66)), lin(vec3(.80,.56,.30)), smoothstep(70., 112., T));
          ca = mix(ca, fat, clamp(mk.r * .9 + mk.g * .62, 0., 1.) * smoothstep(.03, .14, mk.b));
          ca = mix(vec3(dot(ca, vec3(.30,.50,.20))), ca, .60) * vec3(1.02, .90, .84); diffuseColor.rgb = mix(diffuseColor.rgb, ca, gFaccia);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, mix(.24, .52, smoothstep(54., 72., uCuore)) + .16 * fib, gFaccia);`)
        .replace('#include <normal_fragment_maps>', `vec3 nPrima = normal;\n#include <normal_fragment_maps>\n{ vec3 g = vec3(dFdx(fib + tr2 * .8 + gr * .35), dFdy(fib + tr2 * .8 + gr * .35), 0.); normal = normalize(mix(normal, normalize(nPrima - g * .55), gFaccia)); }`);
    };
  });

  // ---- griglia
  const ferro = new THREE.MeshStandardMaterial({ color: 0x3a2f28, metalness: .9, roughness: .42 }); const barra = new THREE.CylinderGeometry(.052, .052, 16, 12, 1).rotateX(Math.PI / 2);
  const griglia = new THREE.InstancedMesh(barra, ferro, 33); const M = new THREE.Matrix4(); for (let i = 0; i < 33; i++) griglia.setMatrixAt(i, M.makeTranslation((i - 16) * .4, -.03, 0)); griglia.frustumCulled = false; scene.add(griglia);

  // ---- brace
  const mBrace = new THREE.ShaderMaterial({ uniforms: { N3, t: tempo, soffio: { value: 1 }, luce: { value: chiave.position.clone().normalize() } },
    vertexShader: `varying vec3 vW, vN, vL; varying float vD; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vL = position; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float t, soffio; uniform vec3 luce; varying vec3 vW, vN, vL; varying float vD; ${RUMORE}
      void main(){ vec3 p = vW, n = normalize(vN); vec4 r1 = texture(N3, p * 1.3), r2 = texture(N3, p * 4.3 + .3); float h = r1.r * .66 + r2.r * .34;
        vec3 g = (r1.gba - .5) * 1.5 + (r2.gba - .5) * 1.25; n = normalize(n - (g - n * dot(g, n)) * 1.5);
        float a = fbm(p * 1.15 + vec3(0., -t * .06, t * .09)), v = abs(fbm(p * 3.1 + 11.) - .47), fes = 1. - smoothstep(.0, .075, v); float su = smoothstep(-.15, .85, normalize(vN).y), giu = smoothstep(-.75, -1.95, vW.y);
        float k = (a - .5) * 2.3 + .34 + fes * .42 + giu * .42 - su * .46 - h * .30; k += (soffio - 1.) * 1.1; k *= .93 + .07 * sin(t * 2.3 + p.x * 3. + p.z * 2.);
        vec3 e = vec3(.055,.0022,.0) * smoothstep(.05,.30,k) + vec3(.62,.045,.001) * smoothstep(.24,.56,k) + vec3(1.7,.34,.012) * smoothstep(.52,.88,k) + vec3(2.2,1.15,.16) * smoothstep(.86,1.25,k);
        float cen = su * smoothstep(.34,.62, fbm(p * 2.6 + 4.)) * (1. - smoothstep(.35,.7,k)); vec3 base = mix(vec3(.010,.0085,.008), vec3(.17,.16,.15), cen) * (.55 + .9 * h);
        float l = max(dot(n, luce), 0.), cav = mix(.35, 1., smoothstep(-2., -1.35, vW.y)); vec3 c = base * (.10 + 1.7 * l) * cav + base * vec3(1.6,.35,.05) * max(-n.y, 0.) + e * (.55 + .75 * smoothstep(.25,.6,h));
        float f = smoothstep(8., 16., vD); c = mix(c, vec3(.0033,.0021,.0015), f); gl_FragColor = vec4(c, 1.); #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('#include <tonemapping_fragment>', '\n#include <tonemapping_fragment>') });
  const forme = []; mBra.traverse((o) => o.isMesh && forme.push(o)); let seme = 9; const rnd = (a = 0, b = 1) => { seme = (seme * 16807) % 2147483647; return a + (b - a) * (seme / 2147483647); };
  const O = new THREE.Object3D();
  for (const f of forme) { const n = 165, im = new THREE.InstancedMesh(f.geometry, mBrace, n), posti = []; f.updateWorldMatrix(true, false); for (let i = 0; i < n; i++) { const q = rnd(.22, .46); O.position.set(rnd(-6, 6), i % 3 ? -1.68 + rnd(-.14, .18) : -1.92, rnd(-6.6, 4.4)); O.rotation.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)); O.scale.setScalar(q); O.updateMatrix(); posti.push([O.position.z, O.matrix.clone().multiply(f.matrixWorld)]); } posti.sort((x, y) => y[0] - x[0]).forEach(([, m], i) => im.setMatrixAt(i, m)); im.frustumCulled = false; im.renderOrder = 2; scene.add(im); }
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(26, 22).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { N3, t: tempo }, vertexShader: `varying vec3 vW; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float t; varying vec3 vW; varying float vD; ${RUMORE} void main(){ float a = fbm(vW * 1.4 + vec3(0., t * .07, 0.)), b = fbm(vW * 6.), v = 1. - smoothstep(0., .07, abs(fbm(vW * 3.7) - .48)); float k = (a - .42) * 2.2 + v * .5 + (b - .5) * .8;
      vec3 c = vec3(.012,.009,.008) * (.4 + b) + vec3(.16,.010,.0) * smoothstep(.1,.5,k) + vec3(1.1,.16,.006) * smoothstep(.45,.95,k); c = mix(c, vec3(.0033,.0021,.0015), smoothstep(7., 13., vD)); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` })); fondo.position.y = -2; fondo.renderOrder = 3; scene.add(fondo);

  // ---- faville e fumo
  const nf = 240, pos = new Float32Array(nf * 3), dat = new Float32Array(nf * 4); for (let i = 0; i < nf; i++) { pos.set([rnd(-4.5, 4.5), 0, rnd(-4.5, 3)], i * 3); dat.set([rnd(), rnd(.05, .15), rnd(0, 6.3), rnd(.5, 1.5)], i * 4); }
  const gf = new THREE.BufferGeometry(); gf.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gf.setAttribute('d', new THREE.BufferAttribute(dat, 4));
  const uPx = { value: 1 }, colpo = { value: 0 };
  const faville = new THREE.Points(gf, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: tempo, px: uPx, colpo }, vertexShader: `attribute vec4 d; uniform float t, px, colpo; varying float a; void main(){ float f = fract(d.x + t * d.y); vec3 p = position; p.y = -1.5 + f * 9.; p.x += sin(f * 9. + d.z) * .32; p.z += cos(f * 7. + d.z) * .26; a = smoothstep(0., .05, f) * pow(1. - f, 1.6) * (.75 + .25 * sin(t * 17. + d.z * 9.)) * (1. + colpo * 2.); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px * d.w * .030 / -v.z, 1., 9. * px / 900.); }`,
    fragmentShader: `varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; float k = exp(-r * r * 4.) * a; gl_FragColor = vec4(vec3(3.2, .95, .16) * k, k); }` })); faville.frustumCulled = false; faville.renderOrder = 5; scene.add(faville);
  const nfu = 6, fumo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { N3, t: tempo, forza: { value: 1 } }, vertexShader: `uniform float t; varying vec2 vU; varying float vA, vS; void main(){ float s = instanceMatrix[3].w * 0. + float(gl_InstanceID); float f = fract(s * .1667 + t * .055); vec3 c = instanceMatrix[3].xyz + vec3(sin(f * 4. + s) * .4, f * 4.2, 0.); vec4 v = viewMatrix * vec4(c, 1.); v.xy += position.xy * (1.2 + f * 3.2); vU = uv; vS = s; vA = smoothstep(0., .25, f) * (1. - f); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float t, forza; varying vec2 vU; varying float vA, vS; ${RUMORE} void main(){ vec2 p = vU * 2. - 1.; float m = smoothstep(1., .1, length(p)); float n = fbm(vec3(vU * 2.6 + vS * 5., t * .16)); gl_FragColor = vec4(vec3(.34,.25,.19), m * smoothstep(.36, .74, n) * vA * .17 * forza); }` }), nfu);
  for (let i = 0; i < nfu; i++) fumo.setMatrixAt(i, M.makeTranslation(rnd(-1.8, 1.8), .1, rnd(-1.4, .4))); fumo.frustumCulled = false; fumo.renderOrder = 6; scene.add(fumo);

  // ---- finitura
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); const comp = new EffectComposer(renderer, rt); comp.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .20, .5, 1.); comp.addPass(bloom); comp.addPass(new OutputPass());

  // ---- stato
  let corrente = 'tomahawk', prossimo = null, cambio = 1, P = 0, Pv = 0, giroX = 0, giroY = 0, vX = 0, vY = 0, trascina = false, W = 1, H = 1, dpr = Math.min(devicePixelRatio, 1.5), set = POSE.pc, attiva = true, mouse = [0, 0], mv = [0, 0], soffio = 0, cuoreV = 54;
  tagli[corrente].visible = true;
  const A = {}, tp = new THREE.Vector3(), tt = new THREE.Vector3();
  function posa(v) { const i = clamp(Math.floor(v), 0, ORDINE.length - 2), k = liscio(clamp(v - i, 0, 1)), a = set[ORDINE[i]], b = set[ORDINE[i + 1]]; tp.fromArray(a.p).lerp(new THREE.Vector3().fromArray(b.p), k); tt.fromArray(a.t).lerp(new THREE.Vector3().fromArray(b.t), k); for (const q of ['alza', 'gira', 'sx', 'sy']) A[q] = lerp(a[q], b[q], k); }
  function misura() { W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; set = W < 820 ? POSE.tel : POSE.pc; scene.fog.near = W < 820 ? 13 : 7; scene.fog.far = W < 820 ? 22 : 15; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); comp.setPixelRatio(dpr); comp.setSize(W, H); bloom.setSize(W * dpr / 2, H * dpr / 2); uPx.value = H * dpr; camera.aspect = W / H; camera.fov = 36; sporco = true; }
  let sporco = true, prima = 0, somma = 0, conta = 0;
  function disegna(dt) {
    tempo.value += fermo ? 0 : dt; const T = tempo.value; Pv = fermo ? P : lerp(Pv, P, 1 - Math.exp(-dt * 6)); posa(Pv);
    mv[0] = lerp(mv[0], mouse[0], 1 - Math.exp(-dt * 3)); mv[1] = lerp(mv[1], mouse[1], 1 - Math.exp(-dt * 3)); soffio = lerp(soffio, 0, 1 - Math.exp(-dt * 1.4));
    camera.position.copy(tp); camera.position.x += mv[0] * .22 + (fermo ? 0 : Math.sin(T * .22) * .10); camera.position.y += -mv[1] * .12; camera.lookAt(tt); camera.setViewOffset(W, H, -A.sx * W, -A.sy * H, W, H);
    if (!trascina) { giroX += vX * dt; giroY = lerp(giroY, 0, 1 - Math.exp(-dt * .9)); vX *= Math.exp(-dt * 2.2); }
    if (prossimo) { cambio += dt * 2.6; if (cambio >= 0 && corrente !== prossimo) { tagli[corrente].visible = false; corrente = prossimo; tagli[corrente].visible = true; } if (cambio >= 1) { cambio = 1; prossimo = null; } }
    const c = liscio(Math.abs(cambio)), g = A.gira; const auto = fermo ? 0 : T * .16;
    perno.position.set(CENTRO[corrente] * (1 - g) * .4, lerp(SPESS[corrente] + .03, 0, g) + A.alza + (1 - c) * 1.1, 0); perno.scale.setScalar(lerp(.55, 1, c));
    const rif = (x) => x - Math.round(x / 6.28318) * 6.28318;
    perno.rotation.set(lerp(0, .30 + giroY, g), RIPOSO[corrente] + rif(auto + giroX) * g + (1 - c) * 1.4 * Math.sign(cambio || 1), 0);
    perno.visible = A.alza < 8.5; const vf = clamp((A.alza - 4.6) / 4.9, 0, 1); fetta.visible = vf > .02; fetta.position.set(0, lerp(1.2, 4.6, vf), 0); fetta.rotation.set(.10 + giroY * .4, (1 - vf) + .42 + Math.sin(T * .35) * .10 + giroX * .35, 0);
    cuoreV = fermo ? cuore.value : lerp(cuoreV, bersaglio, 1 - Math.exp(-dt * 7)); cuore.value = fermo ? bersaglio : cuoreV;
    const tr = 1 + .10 * Math.sin(T * 7.3) + .07 * Math.sin(T * 13.1 + 1), su = A.alza > .02 ? clamp(A.alza / 4.6, 0, 1) : 0; fuoco.intensity = lerp(18, 30, su) * (1 - .86 * vf) * tr * (1 + soffio); fuoco.position.y = lerp(-1.25, 2.1, su); lato.position.y = lerp(-.7, 3.3, su); lato.intensity = 12 * (2 - tr) * (1 - .8 * vf);
    chiave.position.set(-3, 6 + A.alza, -3.4); chiave.target.position.set(0, A.alza, 0); fronte.position.set(2, 4 + A.alza, 6); fronte.target.position.y = A.alza; fronte.intensity = lerp(.7, 1.7, su); griglia.visible = camera.position.y - Math.abs(tt.y) < 14;
    mBrace.uniforms.soffio.value = 1 + soffio * .28; colpo.value = soffio; fumo.material.uniforms.forza.value = 1 - su * .8;
    comp.render(dt);
  }
  function giro(ora) {
    requestAnimationFrame(giro); const dt = Math.min(.05, (ora - prima) / 1000 || .016), vero = ora - prima; prima = ora; if (!attiva || document.hidden) return;
    if (fermo && !sporco) return; sporco = false; disegna(dt);
    if (!fermo && vero < 200) { somma += vero; if (++conta === 80) { const m = somma / conta; if (m > 27 && dpr > .7) { dpr = Math.max(.7, dpr * .82); misura(); } somma = conta = 0; } } // se il dispositivo fatica, si abbassa la risoluzione
  }
  let bersaglio = 54;
  addEventListener('resize', misura); misura();
  await renderer.compileAsync(scene, camera); requestAnimationFrame(giro);

  return {
    scorri(v) { P = v; sporco = true; }, accendi(v) { attiva = v; if (v) sporco = true; }, mouse(x, y) { mouse = [x, y]; },
    scegli(n) { if (n === (prossimo || corrente)) return; if (fermo) { tagli[corrente].visible = false; corrente = n; tagli[n].visible = true; sporco = true; return; } prossimo = n; cambio = -1; giroX *= .0; soffio = .6; },
    prendi() { trascina = true; vX = 0; }, muovi(dx, dy) { giroX += dx * .009; giroY = clamp(giroY + dy * .006, -.9, 1.0); vX = dx * .35; sporco = true; }, lascia() { trascina = false; },
    cuore(t) { bersaglio = t; sporco = true; }, soffia() { soffio = 1; sporco = true; }, salta() { Pv = P; sporco = true; },
    info: () => ({ dpr, disegni: renderer.info.render.calls, corrente, P: Pv }), renderer,
  };
}
