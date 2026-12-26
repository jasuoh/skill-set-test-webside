/* ATELIER KRON
   Light is additive. Each sculpture was rendered once per light source, and the browser adds those
   renders together with its own weights and colour temperatures. That is how the lamps, the sun and
   the hour can change while shadows and reflections stay physically right.
   The light maths mirrors render/lightmix.py. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => calmQuery.matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const PLATES = 'assets/plates/';
  const small = matchMedia('(max-width: 900px)').matches ? '-s' : '';   // lighter passes for phones

  /* ---------- light maths ---------- */
  function kelvin(k) {
    const t = k / 100;
    const c = [
      t <= 66 ? 255 : 329.7 * (t - 60) ** -.1332,
      t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755,
      t >= 66 ? 255 : 138.52 * Math.log(t - 10) - 305.04
    ].map(v => (clamp(v, 0, 255) / 255) ** 2.2);
    const l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    return c.map(v => v / l);
  }

  /* ---------- a canvas that adds up light passes ---------- */
  function relight(canvas, focus) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    let n = 0, size = [1, 1], prog, uni, visible = false, queued = false, weights = [], ready = false;

    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    function program(count) {
      const ids = [...Array(count).keys()];
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl.VERTEX_SHADER, `#version 300 es
        out vec2 uv; uniform vec2 scale, shift;
        void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = (vec2(p.x, 1. - p.y)) * scale + shift; gl_Position = vec4(p * 2. - 1., 0, 1); }`));
      gl.attachShader(p, compile(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in vec2 uv; out vec4 o;
        ${ids.map(i => `uniform sampler2D t${i}; uniform vec3 w${i};`).join('')}
        vec3 dec(vec3 c) { return c * c * c * 4.; }
        void main() {
          vec3 x = vec3(0);
          ${ids.map(i => `x += dec(texture(t${i}, uv).rgb) * w${i};`).join('')}
          float l = dot(x, vec3(.2126, .7152, .0722));
          x += (l - x) * clamp((l - .8) / 6., 0., .75);
          x = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
          float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          o = vec4(pow(x, vec3(1. / 2.2)) + (d - .5) / 255., 1);
        }`));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      gl.useProgram(p);
      uni = { scale: gl.getUniformLocation(p, 'scale'), shift: gl.getUniformLocation(p, 'shift') };
      ids.forEach(i => { gl.uniform1i(gl.getUniformLocation(p, 't' + i), i); uni[i] = gl.getUniformLocation(p, 'w' + i); });
      if (prog) gl.deleteProgram(prog);
      prog = p;
    }

    const load = async src => {
      const r = await fetch(PLATES + src); if (!r.ok) throw new Error(`${src} ${r.status}`);
      return createImageBitmap(await r.blob());
    };

    function draw() {
      queued = false;
      if (!prog || !visible) return;
      const r = Math.min(devicePixelRatio || 1, 2), W = Math.round(canvas.clientWidth * r), H = Math.round(canvas.clientHeight * r);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      gl.viewport(0, 0, W, H);
      const a = (W / H) / (size[0] / size[1]);                      // same as object-fit: cover
      const sx = Math.min(1, a), sy = Math.min(1, 1 / a), f = focus();
      gl.uniform2f(uni.scale, sx, sy); gl.uniform2f(uni.shift, (1 - sx) * f[0], (1 - sy) * f[1]);
      for (let i = 0; i < n; i++) gl.uniform3fv(uni[i], weights[i] || [0, 0, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!ready) { ready = true; canvas.dataset.ready = ''; }
    }
    const request = () => { if (!queued && visible) { queued = true; requestAnimationFrame(draw); } };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; api.onvisible?.(visible); request(); }).observe(canvas);
    new ResizeObserver(request).observe(canvas);
    canvas.addEventListener('webglcontextlost', () => { canvas.hidden = true; });

    const api = {
      get visible() { return visible; },
      /** Adds passes after the existing ones and returns the index of the first. */
      async add(files) {
        const ims = await Promise.all(files.map(load)), first = n;
        ims.forEach((im, i) => {
          gl.activeTexture(gl.TEXTURE0 + first + i);
          gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, im);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        });
        size = [ims[0].width, ims[0].height]; ims.forEach(im => im.close());
        n += ims.length; program(n);
        return first;
      },
      set(w) { weights = w; request(); }
    };
    return api;
  }
  const lamp = (w, k) => kelvin(k).map(v => v * w);

  /* ---------- hero: light travels round the crown toward the pointer ---------- */
  function hero() {
    const box = $('.hero'), canvas = $('#crown'), tall = matchMedia('(max-aspect-ratio: 6/5)').matches;
    const f = tall ? [.5, .06] : [.35, .5];
    const gl = relight(canvas, () => f);
    if (!gl) return;
    const crown = tall ? [.5, .47, 810 / 1440] : [.61, .39, 1440 / 810];   // centre in the picture, picture ratio
    const REST = Math.PI * 1.17;                                    // front left of the crown
    let angle = REST, target = REST, focus = .75, focusTo = .75, running = false, last = 0;

    // Six arcs of rods. The nearest burns brighter and whiter, the far side dims and warms.
    const mix = () => [...Array(6).keys()].map(i => {
      const mid = (i + .5) * Math.PI / 3;
      const d = Math.abs(((mid - angle) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      const near = Math.exp(-((d / .95) ** 2));
      const w = lerp(.6, .1 + 1.25 * near, focus);
      return lamp(w, 2500 + 1500 * clamp(w));
    }).concat([lamp(.42, 7600)]);

    function tick(now) {
      if (!running) return;
      const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
      const k = calm() ? 1 : 1 - Math.exp(-dt * 5);
      angle += (target - angle) * k; focus += (focusTo - focus) * k;
      gl.set(mix());
      if (Math.abs(target - angle) + Math.abs(focusTo - focus) < .002) { running = false; return; }
      requestAnimationFrame(tick);
    }
    const go = () => { if (!running && gl.visible) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
    const aim = a => { a += Math.round((target - a) / (2 * Math.PI)) * 2 * Math.PI; target = a; go(); };  // shortest way round

    let intro = false;
    box.addEventListener('pointermove', e => {
      if (!canvas.hasAttribute('data-ready') || intro) return;
      const r = box.getBoundingClientRect();
      const a = r.width / r.height / crown[2], sx = Math.min(1, a), sy = Math.min(1, 1 / a);
      const dx = (e.clientX - r.left) / r.width - (crown[0] - (1 - sx) * f[0]) / sx;
      const dy = (crown[1] - (1 - sy) * f[1]) / sy - (e.clientY - r.top) / r.height;
      aim(Math.atan2(dy, dx * r.width / r.height)); focusTo = 1;
    });
    box.addEventListener('pointerleave', () => { if (!intro) { aim(REST); focusTo = .75; } });

    gl.add([0, 1, 2, 3, 4, 5].map(i => `arc${i}`).concat('day').map(k => `pass/hero${tall ? '-tall' : ''}-${k}${small}.webp`)).then(() => {
      gl.set(mix());
      if (calm() || scrollY > innerHeight / 2) return;
      // The one authored moment: from the resting picture, the light goes round once and comes home.
      intro = true; const t0 = performance.now(), D = 2600;
      requestAnimationFrame(function lap(now) {
        const t = clamp((now - t0) / D), e = t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
        angle = REST + e * 2 * Math.PI; focus = .75 + .25 * Math.sin(Math.PI * t); gl.set(mix());
        if (t < 1) requestAnimationFrame(lap); else { angle = target = REST; focus = focusTo = .75; intro = false; }
      });
    }).catch(() => { canvas.hidden = true; });
  }

  /* ---------- work: each picture is a lamp switch ---------- */
  function gallery() {
    document.querySelectorAll('.piece').forEach(fig => {
      const shot = $('.shot', fig), btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'switch';
      btn.innerHTML = `<i aria-hidden="true"></i>Lamp <span class="sr">of ${$('h3', fig).textContent}</span>`;
      btn.setAttribute('aria-pressed', 'true');
      btn.addEventListener('click', () => btn.setAttribute('aria-pressed', String(!shot.classList.toggle('off'))));
      $('figcaption', fig).append(btn);
    });
  }

  /* ---------- light: one evening, two materials ---------- */
  // hour of each rendered sun position, its strength and its Kelvin; between two hours they cross-fade
  const SUNS = [[14, 1, 5500], [15, 1, 5200], [16, .98, 4800], [17, .95, 4300], [18, .8, 3700], [18.9, .5, 3100]];
  function curve(h, pts) {
    if (h <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (h <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (h - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
    return pts.at(-1)[1];
  }
  const evening = h => [
    lamp(curve(h, [[17, 0], [18.5, .22], [20, .75], [22, .85]]), 3100),
    lamp(curve(h, [[14, .9], [17, .62], [19, .34], [20.5, .15], [22, .045]]), curve(h, [[14, 6600], [17, 6300], [19.5, 9500], [22, 12000]])),
    ...SUNS.map(([at, w, k], i) => lamp(curve(h, [[SUNS[i - 1]?.[0] ?? 13, 0], [at, w], [SUNS[i + 1]?.[0] ?? 20.1, 0]]), k))
  ];
  const word = h => h < 16 ? 'daylight' : h < 18.75 ? 'low sun' : h < 20.75 ? 'dusk' : 'night';
  const STOPS = [14, 17, 19.5, 22];

  function light() {
    const stage = $('#stage'), still = $('#stage-still'), canvas = $('#kelch'), range = $('#hour'), clock = $('#clock');
    const buttons = [...document.querySelectorAll('.stops button')], form = $('#desk');
    const gl = relight(canvas, () => [.68, .61]);
    const names = ['lamp', 'sky', 'sun1', 'sun2', 'sun3', 'sun4', 'sun5', 'sun6'];
    const slot = {}, share = { bronze: 1, glass: 0 };
    let hour = 17, mat = 'bronze', anim = {}, matAnim = {}, broken = !gl;
    const loading = {};
    const fetchMaterial = m => loading[m] ??= gl.add(names.map(k => `pass/kelch-${m}-${k}${small}.webp`)).then(i => { slot[m] = i; });

    function paint() {
      const total = Math.round(hour * 60), hh = String(Math.floor(total / 60)), mm = String(total % 60).padStart(2, '0');
      const label = `${hh}:${mm}`;
      if (clock.dataset.v !== label) { clock.dataset.v = label; clock.innerHTML = [...label].map(c => `<i${c === ':' ? ' class="colon"' : ''}>${c}</i>`).join(''); }
      range.setAttribute('aria-valuetext', `${label}, ${word(hour)}`);
      const near = STOPS.reduce((a, b) => Math.abs(b - hour) < Math.abs(a - hour) ? b : a);
      buttons.forEach(b => b.setAttribute('aria-current', String(Math.abs(b.dataset.hour - hour) < .26)));
      if (broken) { const s = `${PLATES}kelch-${mat}-${STOPS.indexOf(near)}.webp`; if (!still.src.endsWith(s)) still.src = s; return; }
      const base = evening(hour), w = [];
      for (const m in slot) base.forEach((c, i) => { w[slot[m] + i] = c.map(v => v * share[m]); });
      gl.set(w);
    }
    function tween(from, to, ms, set) {
      const run = {}; if (calm()) { set(to); return run; }
      const t0 = performance.now();
      requestAnimationFrame(function f(now) {
        if (run.stop) return;
        const t = clamp((now - t0) / ms); set(lerp(from, to, 1 - (1 - t) ** 3));
        if (t < 1) requestAnimationFrame(f);
      });
      return run;
    }
    const setHour = h => { hour = clamp(h, 14, 22); range.value = hour; paint(); };

    range.addEventListener('input', () => { anim.stop = true; hour = +range.value; paint(); });
    buttons.forEach(b => b.addEventListener('click', () => { anim.stop = true; anim = tween(hour, +b.dataset.hour, 1100, setHour); }));
    form.addEventListener('submit', e => e.preventDefault());

    // Dragging the picture sideways moves the hour too.
    let grab = null;
    stage.addEventListener('pointerdown', e => { if (e.button) return; grab = { x: e.clientX, h: hour }; anim.stop = true; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', e => { if (grab) setHour(grab.h + (e.clientX - grab.x) / stage.clientWidth * 8); });
    for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, () => { grab = null; });
    stage.addEventListener('dragstart', e => e.preventDefault());

    const alt = () => { still.alt = mat === 'bronze'
      ? 'Kelch: five tilted bronze shades stacked on one stem beside a window. The bronze hides the lamps, so light only escapes between the shades.'
      : 'Kelch: the same five shades in amber glass. The lamps inside are visible and the glass glows.'; };
    async function material(m) {
      if (!broken && !(m in slot)) {
        try { await fetchMaterial(m); } catch { broken = true; canvas.hidden = true; }
      }
      if (form.material.value !== m) return;                        // changed again while loading
      mat = m; alt();
      const from = { ...share }; matAnim.stop = true;
      matAnim = tween(0, 1, 900, t => { for (const k in share) share[k] = lerp(from[k], k === m ? 1 : 0, t); paint(); });
    }
    form.addEventListener('change', e => { if (e.target.name === 'material') material(e.target.value); });

    // Passes load only when the section is near.
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return; io.disconnect();
      material(form.material.value).then(() => { if (!broken) for (const m in share) fetchMaterial(m).then(paint, () => {}); });
    }, { rootMargin: '80% 0px' });
    io.observe(stage);
    hour = +range.value; paint();
  }

  /* ---------- walk: scroll moves the camera through the arches ---------- */
  function walk() {
    const box = $('#walk'), canvas = $('#walk-film'), title = $('#walk-title'), N = 72, frames = [];
    if (calm()) return;
    const g = canvas.getContext('2d'), step = small ? 2 : 1;
    let at = 0, running = false, visible = false;
    const goal = () => Math.round(clamp(-box.getBoundingClientRect().top / (box.offsetHeight - innerHeight)) * (N - 1));   // rest on a whole frame, blends only show in motion
    const nearest = i => { for (let d = 0; d < N; d++) { if (frames[i - d]) return frames[i - d]; if (frames[i + d]) return frames[i + d]; } };
    function cover(im, alpha) {
      const W = canvas.width, H = canvas.height, k = Math.max(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
      g.globalAlpha = alpha; g.drawImage(im, (W - w) * lerp(.42, .5, clamp(at / N * 1.6)), (H - h) / 2, w, h);
    }
    function draw() {
      const r = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(canvas.clientWidth * r), H = Math.round(canvas.clientHeight * r);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const i = Math.floor(at), a = nearest(i), b = nearest(Math.min(N - 1, i + 1)); if (!a) return;
      cover(a, 1); if (b !== a) cover(b, at - i);                    // blend neighbours so slow scrolling stays smooth
      canvas.dataset.ready = '';
      title.style.opacity = 1 - clamp((at - 1) / 5);
    }
    function tick() {
      const to = goal(); at += (to - at) * .16; if (Math.abs(to - at) < .02) at = to;
      draw(); if (visible && at !== to) requestAnimationFrame(tick); else running = false;
    }
    const go = () => { if (!running && visible) { running = true; requestAnimationFrame(tick); } };
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; go(); }).observe(box);
    addEventListener('scroll', go, { passive: true }); addEventListener('resize', go);
    // coarse frames first, so the walk works at once and fills in while you scroll
    const order = [...Array(N).keys()].filter(i => i % step === 0 || i === N - 1).sort((a, b) => (a % 8 ? 1 : 0) - (b % 8 ? 1 : 0) || a - b);
    const near = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return; near.disconnect();
      const pull = async () => { while (order.length) { const i = order.shift(), im = new Image(); im.src = `${PLATES}walk/${String(i).padStart(2, '0')}.webp`; try { await im.decode(); frames[i] = im; running = false; go(); } catch { /* the nearest frame stands in */ } } };
      await Promise.all(Array.from({ length: 5 }, pull));
    }, { rootMargin: '60% 0px' });
    near.observe(box);
  }

  hero(); walk(); gallery(); light();
})();
