/* Passaggio tra due foto: la prima brucia dal basso e lascia vedere la seconda. WebGL puro, senza librerie. */
const VS = `#version 300 es
in vec2 p; out vec2 u; void main(){ u = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D A, B; uniform vec2 ra, rb, res, fa, fb; uniform float k, t, za, zb, sx;
float h(vec2 p){ uvec2 q = uvec2(ivec2(p + 4096.5)); uint x = q.x * 1597334673u ^ q.y * 3812015801u; x = (x ^ (x >> 15u)) * 2246822519u; return float(x ^ (x >> 13u)) / 4294967295.; }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
vec3 foto(sampler2D T, vec2 r, vec2 f, float z){ float a = res.x / res.y, b = r.x / r.y; vec2 s = a > b ? vec2(1., b / a) : vec2(a / b, 1.); s /= z;
  vec2 q = vec2(u.x, 1. - u.y); q.x -= sx; q = f + (q - f) * s; q.x = clamp(q.x, 0., 1.); q.y = clamp(q.y, 0., 1.);
  float caldo = (1. - u.y) * .0011; q += caldo * vec2(sin(u.y * 60. - t * 3.) + sin(u.y * 23. - t * 1.7), 0.); return texture(T, q).rgb; }
void main(){ vec3 b = foto(B, rb, fb, zb); if (k >= 1.) { o = vec4(b, 1.); return; } vec3 a = foto(A, ra, fa, za); vec2 q = vec2(u.x * res.x / res.y, u.y);
  float d = fbm(q * 3.2 + 4.) * .62 + fbm(q * 13.) * .16 + u.y * .55; float e = d - (k * 1.55 - .12);
  a *= mix(.03, 1., smoothstep(.015, .17, e)); vec3 c = mix(b, a, smoothstep(-.004, .004, e)); float g = exp(-abs(e) * 95.), g2 = exp(-abs(e - .012) * 26.) * step(0., e);
  c += (vec3(3.2,1.5,.35) * g + vec3(1.2,.22,.02) * g2 * (.6 + .4 * n(q * 30. + t * 5.))) * smoothstep(0., .04, k) * smoothstep(1., .94, k); o = vec4(c, 1.); }`;

export function creaBrucia(canvas, { fermo = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('WebGL2 assente');
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['A', 'B', 'ra', 'rb', 'res', 'fa', 'fb', 'k', 't', 'za', 'zb', 'sx'].map((n) => [n, gl.getUniformLocation(pr, n)])); gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1);
  const pronte = new Map(); let A = null, B = null, k = 1, attiva = false, prima = 0, nata = 0, natA = 0, T = 0, chiesta = 0;
  const carica = (src, fuoco) => { if (!pronte.has(src)) pronte.set(src, (async () => { const im = new Image(); im.src = src; await im.decode(); const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return { t, r: [im.naturalWidth, im.naturalHeight], f: fuoco }; })()); return pronte.get(src); };
  function disegna(ora) {
    const dt = Math.min(.05, (ora - prima) / 1000 || .016); prima = ora; T += dt; if (k < 1) k = Math.min(1, k + dt / 1.7); if (!B) return;
    const d = Math.min(devicePixelRatio, 1.5), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h);
    const a = A || B; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.t);
    const z = (n) => (fermo ? 1 : 1 + .07 * (1 - Math.exp(-(T - n) / 9))); gl.uniform2fv(U.ra, a.r); gl.uniform2fv(U.rb, B.r); gl.uniform2fv(U.fa, a.f); gl.uniform2fv(U.fb, B.f); gl.uniform2f(U.res, w, h); gl.uniform1f(U.k, k); gl.uniform1f(U.t, fermo ? 0 : T); gl.uniform1f(U.za, z(natA)); gl.uniform1f(U.zb, z(nata)); gl.uniform1f(U.sx, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const giro = (ora) => { if (!attiva) return; disegna(ora); requestAnimationFrame(giro); };
  return {
    prepara: (src, f) => carica(src, f),
    async mostra(src, fuoco) { const io = ++chiesta, x = await carica(src, fuoco); if (io !== chiesta || x === B) return; A = B; natA = nata; B = x; nata = T; k = A && !fermo ? 0 : 1; if (fermo || !attiva) requestAnimationFrame(disegna); },
    accendi(v) { if (v && !attiva && !fermo) { attiva = true; prima = performance.now(); requestAnimationFrame(giro); } else if (!v) attiva = false; if (fermo) requestAnimationFrame(disegna); },
    stato: () => ({ k, pronto: !!B }),
  };
}
