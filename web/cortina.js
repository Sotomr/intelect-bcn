/* Vivere et Cogitare: one still per day. A winter wood seen from a train, never the same twice:
   light, distance, snow and blur come from the date; a busier day is a denser wood.
   Stills are drawn once and do not move. */
'use strict';
window.Cortina = (() => {
  const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
  // sky high, sky low, trunks, snow in shade, snow in light
  const LIGHT = [
    ['#b4c2cd', '#e6ebec', '#3d3a33', '#b9c6d2', '#f2f5f6'], // overcast
    ['#5d7d99', '#c9d6dc', '#23272b', '#a5b8c8', '#e2eaee'], // blue hour
    ['#9fb0b4', '#ecdcbd', '#41342a', '#cbc7c0', '#f6f0e4'], // low sun
    ['#c5cec8', '#e2e7e2', '#5a6258', '#ced6d1', '#f0f3ef'], // fog
    ['#8a9ba0', '#e3c9a8', '#2f2a27', '#b3bcc4', '#efe9e0'], // last light
  ].map(p => new Float32Array(p.flatMap(rgb)));
  const FRAG = `precision highp float;
uniform vec2 R;uniform float K,V,N,Z,S;uniform vec3 C[5];
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 p){return .55*n(p)+.29*n(p*2.13+7.)+.16*n(p*4.31+3.);}
void main(){
 vec2 p=gl_FragCoord.xy;float y=p.y/R.y,x=p.x*(420./R.y)*Z+K*640.;
 float k=x+18.*n(vec2(x*.01,y*1.6));
 float r=mix(f(vec2(k*.034,y*1.1+K)),f(vec2(k*.05,.3+K)),.3+.7*V);
 vec3 s=mix(C[1],C[0],smoothstep(S-.1,1.05,y));
 float tr=smoothstep(.50,.66,r+(N-.45)*.13)*(.35+.65*n(vec2(x*.004,2.+K)));
 s=mix(s,C[2],tr*.9);
 s=mix(s,C[2]*1.5,.32*smoothstep(.55,.8,f(vec2(x*.02,y*5.)))*smoothstep(.35,.8,y));
 float l=S+.07*(n(vec2(x*.0017,4.))-.5);
 vec3 w=mix(C[3],C[4],.45+.55*f(vec2(x*.004,y*13.)));
 vec3 c=mix(w,s,smoothstep(l-.006,l+.014,y));
 float g=(h(p+K*17.)-.5)*.6+(n(p*1.1+K*31.)-.5)*.7,u=dot(c,vec3(.3,.6,.1));
 c+=g*(.045+.075*(1.-abs(u*2.-1.)));
 gl_FragColor=vec4(c,1.);}`;
  const cv = document.createElement('canvas');
  let gl = null, U = {};
  function setup() {
    try {
      gl = cv.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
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
      ['R', 'K', 'V', 'N', 'Z', 'S', 'C'].forEach(k => { U[k] = gl.getUniformLocation(prog, k); });
    } catch { gl = null; }
  }
  setup();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; });
  cv.addEventListener('webglcontextrestored', () => { setup(); near.forEach(draw); });

  const rnd = (seed, i) => { const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453; return x - Math.floor(x); };
  // <div class="frame" data-seed="20465" data-n="4"><canvas></canvas>…</div>
  function draw(frame) {
    const to = frame.querySelector('canvas'), w = frame.clientWidth, hh = frame.clientHeight;
    if (!gl || !to || !w || !hh) return; // without WebGL the stylesheet's still sky and snow stay
    const d = Math.min(devicePixelRatio || 1, 1.5), W = Math.round(w * d), H = Math.round(hh * d);
    if (to.width === W && to.height === H && to.done) return;
    const seed = Number(frame.dataset.seed) || 1, busy = Math.min(1, (Number(frame.dataset.n) || 0) / 9);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    gl.viewport(0, 0, W, H);
    gl.uniform2f(U.R, W, H);
    gl.uniform1f(U.K, seed % 97 + rnd(seed, 1));
    gl.uniform1f(U.V, rnd(seed, 2) < .3 ? .75 : rnd(seed, 3) * .3);
    gl.uniform1f(U.N, .12 + busy * .8);
    gl.uniform1f(U.Z, .55 + rnd(seed, 4) * 1.1);
    gl.uniform1f(U.S, .4 + rnd(seed, 5) * .08);
    gl.uniform3fv(U.C, LIGHT[(seed * 2 + Math.floor(seed / 5)) % LIGHT.length]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    to.width = W; to.height = H;
    to.getContext('2d').drawImage(cv, 0, 0);
    to.done = true;
    frame.classList.add('drawn');
  }
  // Draw a still shortly before it is reached; free it when it is far away.
  const near = new Set();
  const watcher = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) { near.add(e.target); draw(e.target); return; }
    near.delete(e.target);
    const c = e.target.querySelector('canvas');
    if (c) { c.done = false; c.width = c.height = 0; }
  }), { rootMargin: '900px 0px' });
  let timer;
  addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => near.forEach(draw), 150); });
  return { frames(root) { watcher.disconnect(); near.clear(); root.querySelectorAll('.frame').forEach(f => watcher.observe(f)); } };
})();
