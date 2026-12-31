/* Vivere et Cogitare: the strip of light at the top of every view.
   It draws the open day (or month, or section) as a wood seen from a moving train.
   Moving smears it; stopping lets it settle. The app decides what each strip means. */
'use strict';
window.Cortina = ({ stage, stick, header, intro, chips, onPick, onScroll, onSwipe }) => {
  const MAX = 7;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
  const PALETTE = new Float32Array(['#b4c2cd', '#e6ebec', '#3d3a33', '#b9c6d2', '#f2f5f6'].flatMap(rgb));
  const FLAT = rgb('#d6ddde'), PAPER = rgb('#e8edee');

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  stage.append(canvas);
  const strips = [...Array(MAX)].map((_, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'strip';
    el.innerHTML = '<small></small><b></b><em></em><span class="w"></span>';
    el.hidden = true;
    el.onclick = () => { const s = strips[i]; if (s.key != null && !el.disabled) onPick(s.key); };
    stage.append(el);
    return { el, small: el.children[0], big: el.children[1], note: el.children[2], sub: el.children[3], n: 0, key: null, tw: 0, sw: 0, lift: 0, x: 1, vx: 0, g: i, vg: 0, gt: i, e: 0, et: 0 };
  });
  let count = 0, open = -1, low = false;

  /* ── Sizes: the strip starts tall and folds as the page scrolls ── */
  const probe = document.createElement('div'); // small viewport height: the phone's URL bar must not resize the strip
  probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
  document.body.append(probe);
  let W = 1000, tall = 400, short = 190, dpr = 1, headH = 0, lead = 0, pinned = true;
  const isSmall = () => W < 720;
  const fold = () => Math.min(tall - short, Math.max(0, scrollY - lead - (pinned ? 0 : headH)));
  const covered = () => stick.offsetHeight - (tall - short) + (pinned ? headH : 0);
  const measure = s => { s.tw = s.big.offsetWidth; s.sw = s.sub.offsetWidth; s.lift = /[gjpqy]/.test(s.big.textContent) ? 30 : 0; };
  function size() {
    W = stage.clientWidth || innerWidth;
    const vh = probe.offsetHeight || innerHeight, small = isSmall();
    tall = Math.round(low ? (small ? Math.min(170, vh * .22) : Math.min(240, vh * .28)) : (small ? Math.min(230, vh * .29) : Math.min(370, vh * .4)));
    short = Math.min(tall, small ? 100 : 158);
    headH = header.offsetHeight; lead = intro.offsetHeight;
    pinned = getComputedStyle(header).position === 'sticky';
    stage.style.height = tall + 'px';
    stick.style.top = (pinned ? headH : 0) - (tall - short) + 'px';
    document.documentElement.style.setProperty('--covered', covered() + 'px');
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    const cw = Math.round(W * dpr), ch = Math.round(tall * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw; canvas.height = ch;
      if (gl) gl.viewport(0, 0, cw, ch);
      last = 0;
    }
    strips.forEach(measure);
    chipTarget();
    wake();
  }

  /* ── Light ── */
  const FRAG = `precision highp float;
uniform vec2 R,O;uniform float T,V,W,H,D,S;uniform vec3 C[5],un,bg;uniform float L[8],E[7],P[7],Q[7],N[7];
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){return .55*n(p)+.29*n(p*2.13+7.)+.16*n(p*4.31+3.);}
vec3 wood(float x,float y,float N1){
 float k=x+18.*n(vec2(x*.01,y*1.6));
 float r=mix(f(vec2(k*.034,y*1.1)),f(vec2(k*.05,.3)),.3+.7*V);
 vec3 s=mix(C[1],C[0],y*.9);
 float tr=smoothstep(.50,.66,r+(N1-.45)*.13)*(.35+.65*n(vec2(x*.004,2.)));
 s=mix(s,C[2],tr*.9);
 s=mix(s,C[2]*1.5,.35*smoothstep(.55,.8,f(vec2(x*.02,y*5.)))*smoothstep(.35,.8,y));
 float l=max(.27,S)+.13*n(vec2(x*.0017,4.));
 vec3 w=mix(C[3],C[4],.45+.55*f(vec2(x*.004,y*13.)));
 return mix(w,s,smoothstep(l-.006,l+.014,y));}
void main(){
 vec2 p=gl_FragCoord.xy/D,q=p-O;
 float d=length(q)/R.x,rz=(d-W*1.5)*8.,ring=exp(-rz*rz)*(1.-W)*step(.001,W);
 vec2 o=normalize(q+.001)*ring;
 float e=0.,g=0.,cx=0.,ed=9.,op=0.,de=0.;
 for(int i=0;i<7;i++){if(p.x>=L[i]&&p.x<L[i+1]){e=E[i];g=P[i];op=Q[i];de=N[i];cx=(L[i]+L[i+1])*.5;ed=min(p.x-L[i],L[i+1]-p.x);}}
 vec3 c=wood((p.x-cx)-o.x*90.+g*640.+T*2.2,p.y/H+o.y*.16,de);
 // Closed days are paler, so the open one is the one in focus.
 c=mix(mix(c,C[4],.42),c,op);
 c+=ring*.16;
 float ex=smoothstep(0.,1.,e);c=mix(un,c,ex);
 float gr=(h(p*D+floor(T*9.)*17.)-.5)*.6+(n(p*1.1+floor(T*9.)*31.)-.5)*.7,lu=dot(c,vec3(.3,.6,.1));
 c+=gr*(.045+.075*(1.-abs(lu*2.-1.)))*mix(.35,1.,ex);
 gl_FragColor=vec4(mix(bg,c,smoothstep(1.7,2.5,ed)),1.);}`;
  let gl = null, U = {};
  function setup() {
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false });
      if (!gl) throw new Error('webgl');
      const prog = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      U = {};
      ['R', 'O', 'T', 'V', 'W', 'H', 'D', 'S', 'C', 'un', 'bg', 'L', 'E', 'P', 'Q', 'N'].forEach(k => { U[k] = gl.getUniformLocation(prog, k); });
      gl.uniform3fv(U.C, PALETTE); gl.uniform3fv(U.un, FLAT); gl.uniform3fv(U.bg, PAPER);
      gl.viewport(0, 0, canvas.width, canvas.height);
    } catch { gl = null; }
    // Without WebGL the strips keep a still sky-and-snow gradient from the stylesheet.
    stage.classList.toggle('still', !gl);
    canvas.hidden = !gl;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; stage.classList.add('still'); canvas.hidden = true; });
  canvas.addEventListener('webglcontextrestored', () => { setup(); wake(); });

  /* ── Melting topic chips ── */
  const goo = document.createElement('div');
  goo.className = 'goo'; goo.setAttribute('aria-hidden', 'true');
  goo.innerHTML = '<span></span><span></span>';
  const drops = [{ x: 0, v: 0, w: 60, u: 0 }, { x: 0, v: 0, w: 60, u: 0 }];
  let chipX = 0, chipW = 60, chipsSet = false;
  function chipTarget() {
    if (goo.parentNode !== chips) chips.prepend(goo);
    const b = chips.querySelector('[aria-pressed=true]');
    if (!b || !b.offsetWidth) { chipsSet = false; return; }
    chipX = b.offsetLeft; chipW = b.offsetWidth;
    if (!chipsSet) { chipsSet = true; drops.forEach(d => { d.x = chipX; d.w = chipW; d.v = d.u = 0; }); }
  }

  /* ── Rows on screen lag a little behind the scroll ── */
  const seen = new Set();
  const watcher = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) seen.add(e.target); else { seen.delete(e.target); e.target.style.transform = ''; }
  }));

  /* ── Motion ── */
  let speed = 0, smear = 0, snow = 0, time = 0, last = 0, busy = 0, idle = 0, running = false, lastY = scrollY;
  let ring = 0, ringAt = [0, 0], ringY = 0;
  function wake() {
    busy = performance.now() + 1600;
    idle = busy + 25000; // then it holds the last frame, to spare the battery
    if (!running) { running = true; last = 0; requestAnimationFrame(frame); }
  }
  const spring = (o, x, v, to, k, c, dt) => { o[v] += ((to - o[x]) * k - o[v] * c) * dt; o[x] += o[v] * dt; };
  function frame(now) {
    if (now > (calm ? busy : idle)) { running = false; return; }
    requestAnimationFrame(frame);
    if (now >= busy && now - last < 1000 / 12) return;
    const el = last ? Math.min(.05, Math.max(0, now - last) / 1000) : .016;
    last = now;
    if (!calm) time += el;
    const N = 3, dt = el / N, small = isSmall(), live = strips.slice(0, count);
    const wide = small ? (count < 4 ? 2 : 3.6) : 3.2;
    let moving = 0;
    live.forEach((s, i) => {
      const to = i === open ? wide : 1;
      if (calm) { s.x = to; s.g = s.gt; s.e = s.et; return; }
      for (let j = 0; j < N; j++) { spring(s, 'x', 'vx', to, 150, 17, dt); spring(s, 'g', 'vg', s.gt, 60, 14, dt); }
      s.e += (s.et - s.e) * Math.min(1, el * 7);
      moving = Math.max(moving, Math.abs(s.vx) * .09, Math.abs(s.vg) * .16);
    });
    speed *= Math.pow(.015, el);
    const v = calm ? 0 : Math.min(1, Math.max(Math.abs(speed) / 70, moving));
    smear += (v - smear) * Math.min(1, el * (v > smear ? 14 : 3.2));
    if (ring) { ring += el / 1.05; if (ring >= 1) ring = 0; }

    const edges = new Float32Array(MAX + 1).fill(W + 2), vh = tall - fold();
    const total = live.reduce((a, s) => a + Math.max(.3, s.x), 0) || 1;
    let x = 0, high = (small ? 56 : 92) / vh; // day names always sit on snow, never on a trunk
    live.forEach((s, i) => {
      const w = Math.max(.3, s.x) / total * W, pad = small ? 7 : 12;
      const o = count === 1 ? 1 : Math.max(0, Math.min(1.08, (s.x - 1) / (wide - 1)));
      const base = small ? .125 : .21, foot = s.note.textContent && !small ? 25 : 0, fit = s.tw ? (w - pad * 2 - (small ? 4 : 24)) / s.tw : 1;
      const full = Math.max(base, Math.min(Math.min(1, vh / (small ? 260 : 400)) * (small ? .62 : 1) * .86, fit));
      const k = base + (full - base) * o;
      edges[i] = x; s.o = Math.min(1, o);
      s.el.style.width = w + 'px';
      s.el.style.transform = `translateX(${x}px)`;
      s.big.style.transform = `translate(${pad + o * (small ? 3 : 10)}px,${(small ? -5 : -7) - s.lift * k - foot * (1 - s.o)}px) scale(${k})`;
      s.small.style.transform = `translate(${pad}px,${-(148 * base + foot + s.lift * base + (small ? 17 : 21))}px)`;
      s.note.style.transform = `translate(${pad}px,-11px)`;
      s.note.style.opacity = small ? 0 : 1 - Math.min(1, o * 2.5);
      s.small.style.opacity = 1 - Math.min(1, o * 2.5);
      // The label sits on the snow: beside the number if it fits, else above it with more snow.
      const side = pad + s.tw * k + (small ? 14 : 30);
      if (side + s.sw + 6 < w || i !== open) { s.sub.style.left = side + 'px'; s.sub.style.bottom = small ? '14px' : ''; }
      else {
        const up = 148 * k + s.lift * k + (small ? 15 : 26);
        s.sub.style.left = pad + (small ? 5 : 14) + 'px'; s.sub.style.bottom = up + 'px';
        high = Math.min(.62, (up + 42) / vh);
      }
      s.sub.style.opacity = Math.max(0, (o - .6) * 2.5);
      x += w;
    });
    snow += (high - snow) * (calm ? 1 : Math.min(1, el * 9));
    edges[count] = W + 1; edges[0] = -1;
    if (gl) {
      const pick = key => { const a = new Float32Array(MAX); live.forEach((s, i) => { a[i] = s[key]; }); return a; };
      gl.uniform2f(U.R, W, tall); gl.uniform2fv(U.O, ringAt);
      gl.uniform1f(U.T, time); gl.uniform1f(U.V, smear); gl.uniform1f(U.W, ring); gl.uniform1f(U.H, vh); gl.uniform1f(U.D, dpr); gl.uniform1f(U.S, snow);
      gl.uniform1fv(U.L, edges); gl.uniform1fv(U.E, pick('e')); gl.uniform1fv(U.P, pick('g')); gl.uniform1fv(U.Q, pick('o')); gl.uniform1fv(U.N, pick('n'));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (!calm) {
      const lag = Math.max(-26, Math.min(26, speed * .34)), vhh = innerHeight;
      if (Math.abs(lag) > .2 || ring || seen.moved) {
        const at = [...seen].map(r => [r, r.offsetTop - scrollY]);
        seen.moved = false;
        for (const [r, y] of at) {
          const k = Math.max(0, Math.min(1, lag > 0 ? y / vhh : 1 - y / vhh)), z = (Math.abs(y + 30 - ringY) / W - ring * 1.5) * 8;
          const tx = ring ? -26 * Math.exp(-z * z) * (1 - ring) : 0, ty = lag * k, on = Math.abs(ty) > .2 || Math.abs(tx) > .2;
          r.style.transform = on ? `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0)` : '';
          if (on) seen.moved = true;
        }
      }
    }
    drops.forEach((d, i) => {
      if (calm) { d.x = chipX; d.w = chipW; }
      else for (let j = 0; j < N; j++) { spring(d, 'x', 'v', chipX, i ? 95 : 210, i ? 17 : 23, dt); spring(d, 'w', 'u', chipW, 160, 22, dt); }
      goo.children[i].style.transform = `translateX(${d.x}px)`;
      goo.children[i].style.width = Math.max(20, d.w) + 'px';
    });
  }

  let lock = 0;
  addEventListener('scroll', () => {
    speed += (scrollY - lastY) * .22; lastY = scrollY;
    if (performance.now() >= lock) onScroll(scrollY > 40 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2 ? Infinity : scrollY + covered() + 70); // at the very end, the last day
    wake();
  }, { passive: true });
  addEventListener('scrollend', () => { lock = 0; });
  // On a phone, swiping the strip turns the week.
  let from = null;
  stage.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  stage.addEventListener('touchend', e => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.6) onSwipe(dx < 0 ? 1 : -1);
  }, { passive: true });

  setup();
  new ResizeObserver(size).observe(stage.parentNode);
  new ResizeObserver(size).observe(header);
  new ResizeObserver(size).observe(intro);
  addEventListener('resize', size);
  if (document.fonts) document.fonts.ready.then(size);

  return {
    /* list: [{ key, small, big, title, note, label, on, at }], openKey: which one is open */
    set(list, openKey, isLow) {
      const n = Math.min(MAX, list.length), fresh = n !== count, resize = low !== !!isLow;
      count = n; low = !!isLow;
      strips.forEach((s, i) => {
        const v = list[i];
        s.el.hidden = !v;
        if (!v) { s.key = null; return; }
        s.key = v.key; s.et = v.on ? 1 : 0; s.gt = v.at;
        if (fresh) { s.x = 1; s.vx = 0; s.g = v.at; s.vg = 0; }
        s.note.textContent = v.on ? v.note : v.none || ''; s.n = Math.min(1, (v.n || 0) / 9);
        s.small.textContent = v.small; s.big.textContent = v.big;
        s.sub.textContent = v.title;
        const note = document.createElement('i'); note.textContent = v.note; s.sub.append(note);
        s.el.disabled = !v.on || n === 1;
        s.el.classList.toggle('empty', !v.on);
        s.el.setAttribute('aria-label', v.label);
        measure(s);
      });
      this.open(openKey);
      if (resize) size();
      wake();
    },
    open(key) {
      open = strips.findIndex((s, i) => i < count && s.key === key);
      strips.forEach((s, i) => { if (i === open) s.el.setAttribute('aria-current', 'true'); else s.el.removeAttribute('aria-current'); });
      wake();
    },
    chips() { chipTarget(); wake(); },
    rows(root) { watcher.disconnect(); seen.clear(); root.querySelectorAll('.row').forEach(r => watcher.observe(r)); },
    wave(x, y) {
      if (calm) return;
      const b = stage.getBoundingClientRect();
      ring = .001; ringAt = [x - b.left, b.bottom - y]; ringY = y; wake();
    },
    nudge() { if (!calm) speed += 26; wake(); },
    goTo(el, instant) {
      const y = el ? Math.max(0, el.getBoundingClientRect().top + scrollY - covered() + 4) : 0;
      lock = performance.now() + (calm || instant ? 60 : 1100);
      scrollTo({ top: y, behavior: calm || instant ? 'instant' : 'smooth' });
      wake();
    },
    covered,
  };
};
