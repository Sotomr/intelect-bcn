/* Vivere et Cogitare: learns the reader's taste from what they save.
   Everything happens on the device: nothing about the reader is sent anywhere.

   Each event becomes a small vector (themes, words, organiser, venue, kind). A saved
   event pulls similar ones up; "not for me" pushes similar ones down. Until there are
   enough saves, the daily server picks (recommend.py) lead; they fade as saves grow. */
'use strict';
const Taste = (() => {
  const fold = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[·.](?=l)/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Themes in the three languages of the agenda, so a Catalan save also finds an English talk.
  const THEMES = {
    ia: ['IA', 'AI', /\b(ia|ai|ml|llms?|gpt|xai|agents?|machine learning|deep learning|inteligencia artificial|intelligencia artificial|artificial intelligence|neural|algoritm\w*|algorithm\w*)\b/],
    software: ['Software', 'Software', /\b(software|codi|codigo|code|coding|developers?|desenvolupadors?|programa(cio|cion|r|dors?|dores)|python|open source|hackathon|builders?)\b/],
    maths: ['Matemàtiques', 'Maths', /\b(matemat\w*|mathemat\w*|maths?|algebras?|geometr\w*|topolog\w*|probabil\w*|estadistic\w*|statistic\w*|theorem|teorema|hecke)\b/],
    physics: ['Física', 'Physics', /\b(fisic\w*|physic\w*|quantum|quantic\w*|cuantic\w*|particul\w*|relativ(itat|idad|ity)|holograph\w*|inflation|gravita\w*|fusio)\b/],
    astro: ['Astronomia', 'Astronomy', /\b(astr[eo]\w*|radioastr\w*|cosmo\w*|univers\w*|galax\w*|estrell\w*|estel\w*|stars?|stellar|black holes?|forats? negres?|gaia|telescop\w*|asteroid\w*|meteor\w*|planet\w*|sideral|spacetime|espai temps)\b/],
    bio: ['Biologia i salut', 'Biology and health', /\b(biolog\w*|biotech|techbio|genetic\w*|cervell|cerebro|brain|neuro\w*|epidemi\w*|disease\w*|malalt\w*|enfermedad\w*|salut|salud|health|menopausa|evoluci\w*|chemotaxis|cel ?lul\w*|medic\w*)\b/],
    earth: ['Clima i energia', 'Climate and energy', /\b(clim\w*|energ\w*|hidrogen\w*|nuclears?|ecolog\w*|ecosocial\w*|eco sociales?|sostenib\w*|mineral\w*|terres rares|floods?|circular)\b/],
    philosophy: ['Filosofia', 'Philosophy', /\b(filosof\w*|philosoph\w*|etica|ethics?|realitat|realidad|hiperrealitat|veritat|verdad|pensament|pensamiento|consciencia|haraway|debord|subjectiv\w*|utopi\w*)\b/],
    politics: ['Política', 'Politics', /\b(politi\w*|democra\w*|feixis\w*|antifeixis\w*|fascis\w*|extrema dreta|parlament\w*|poder|totalitar\w*|anarquis\w*|impunitat|catalunya havia|estat)\b/],
    world: ['Geopolítica', 'Geopolitics', /\b(geopoliti\w*|europ\w*|xina|china|russi\w*|ucrain\w*|guerra|seguretat|defensa|otan|nato|centreamerica|internacional\w*|pau)\b/],
    economy: ['Economia', 'Economics', /\b(econom\w*|macroeconom\w*|mercat\w*|finan\w*|comerc\w*|comercial\w*|capitalis\w*|pressupost\w*|firms|competitiva)\b/],
    startups: ['Empresa i startups', 'Business and startups', /\b(startups?|founders?|fundadors?|cofundador\w*|empresa|empreses|empresas|business|venture|vc|bootstrapping|product\w?|inversi\w*|networking)\b/],
    cinema: ['Cinema', 'Film', /\b(cine\w*|film\w*|pel ?licul\w*|peliculas?|documentals?|projecci\w*|screening|cineasta|xcentric)\b/],
    books: ['Llibres', 'Books', /\b(llibres?|libros?|books?|lectura|literat\w*|novel\w*|poesi\w*|poetr\w*|escriptor\w*|pagines)\b/],
    history: ['Història', 'History', /\b(histori\w*|memoria|republica|slavery|esclav\w*|segle|siglo)\b/],
    arts: ['Art i música', 'Art and music', /\b(art|arts|artist\w*|museu|museo|picasso|fotografi\w*|astrofotografia|jazz|music\w*|concert\w*|teatre|teatro|dansa|circ)\b/],
    society: ['Societat', 'Society', /\b(societat|sociedad|social\w*|feminis\w*|femeni|genere|gender|sexis\w*|educaci\w*|ensenyar|joves|jovenes|llengu\w*)\b/],
  };
  const STOP = new Set(('amb dels les una uns per que com del sobre entre des fins sessio sessions presentacio carrec colloqui xerrada conferencia debat taula rodona tertulia cicle cafe club ' +
    'con los las una para por como desde hasta sesion charla coloquio mesa redonda seminario seminari ciclo ' +
    'the and for with from into what how why session talk seminar lecture introduction applications ' +
    'barcelona catalunya primera segona proxima sera aquest aquesta quin quina quins quines cada gent persones public entrada gratuita inscripcio').split(' '));

  // Raw features of an event: themes weigh most; plain words only refine.
  function features(e) {
    const title = fold(e.title), body = fold([e.desc, e.topic, e.kind].join(' ')), f = {};
    for (const [k, [, , rx]] of Object.entries(THEMES)) {
      const w = rx.test(title) ? 1 : rx.test(body) ? .7 : 0;
      if (w) f['t:' + k] = w;
    }
    if (e.group) f['g:' + e.group] = .45;
    if (e.org) f['o:' + fold(e.org).slice(0, 40)] = .55;
    if (e.venue) f['v:' + fold(e.venue).slice(0, 40)] = .25;
    if (e.kind) f['k:' + fold(e.kind)] = .3;
    for (const w of new Set(title.split(' '))) if (w.length > 4 && !STOP.has(w) && !/^\d+$/.test(w)) f['w:' + w.slice(0, 7)] = .4;
    return f;
  }
  // Rare features say more about taste than common ones.
  function weigher(all) {
    const df = {}, N = all.length || 1;
    all.forEach(f => Object.keys(f).forEach(k => { df[k] = (df[k] || 0) + 1; }));
    return f => {
      const v = {}; let n = 0;
      for (const k in f) { v[k] = f[k] * (.5 + Math.log((N + 1) / ((df[k] || 0) + 1)) / Math.log(N + 1)); n += v[k] * v[k]; }
      n = Math.sqrt(n) || 1;
      for (const k in v) v[k] /= n;
      return v;
    };
  }
  const dot = (a, b) => { let s = 0; for (const k in a) if (b[k]) s += a[k] * b[k]; return s; };

  const HALF_LIFE = 150 * 864e5; // tastes change: a save counts half after five months
  /* events: candidates [{id,date,title,org,venue,topic,kind,desc,group,prior}], prior in 0..1 from the server picks.
     signals: {id: {k: 1 saved | .5 followed up | -1 not for me, at, title, f}} */
  function recommend(events, signals, { now = Date.now(), max = 8, perOrg = 2 } = {}) {
    const raw = events.map(features), vec = weigher(raw);
    const known = Object.entries(signals || {}).map(([id, s]) => ({ id, title: s.title, w: s.k * Math.pow(.5, Math.max(0, now - s.at) / HALF_LIFE), v: vec(s.f || {}) }));
    const liked = known.filter(s => s.w > 0), not = known.filter(s => s.w < 0);
    const evidence = liked.reduce((a, s) => a + s.w, 0), trust = Math.min(.9, evidence / (evidence + 1));
    const profile = {};
    liked.forEach(s => { for (const k in s.v) profile[k] = (profile[k] || 0) + s.w * s.v[k]; });
    const len = Math.sqrt(dot(profile, profile)) || 1;
    const rows = events.map((e, i) => {
      const v = vec(raw[i]);
      // Close to one saved event is enough: a reader can like both cinema and black holes.
      const near = liked.map(s => ({ s, d: dot(v, s.v) * (.6 + .4 * Math.min(1, s.w)) })).sort((a, b) => b.d - a.d);
      const fit = near.length ? .65 * near[0].d + .35 * dot(v, profile) / len : 0;
      const bad = Math.max(0, ...not.map(s => dot(v, s.v) * -s.w));
      return { e, v, fit, bad, like: near[0] && near[0].d > .22 ? near[0].s.title : '' };
    });
    const top = Math.max(.2, ...rows.map(r => r.fit));
    rows.forEach(r => { r.score = (1 - trust) * (r.e.prior || 0) + trust * (r.fit / top) - .9 * r.bad; });
    // Pick one by one, preferring variety over near-copies of what is already picked.
    const out = [], orgs = {}, pool = rows.filter(r => !signals?.[r.e.id] && r.score > .12);
    while (out.length < max && pool.length) {
      let best = null, bestScore = -Infinity;
      for (const r of pool) {
        const near = Math.max(0, ...out.map(o => dot(r.v, o.v))), s = r.score - .28 * near;
        if (near < .8 && (orgs[r.e.org] || 0) < perOrg && s > bestScore) { best = r; bestScore = s; }
      }
      if (!best || bestScore < .02) break;
      out.push(best); orgs[best.e.org] = (orgs[best.e.org] || 0) + 1;
      pool.splice(pool.indexOf(best), 1);
    }
    return out.map(r => ({ id: r.e.id, score: r.score, like: trust > .2 && r.fit / top > .35 ? r.like : '' }));
  }
  // What the reader likes, as shares: from their saves, or from the picks while there are none.
  function portrait(items, lang = 'ca', max = 4) {
    const sum = {};
    items.forEach(({ f, w }) => Object.keys(f || {}).forEach(k => { if (k.startsWith('t:') && w > 0) sum[k.slice(2)] = (sum[k.slice(2)] || 0) + w * f[k]; }));
    const list = Object.entries(sum).filter(([k]) => THEMES[k]).sort((a, b) => b[1] - a[1]).slice(0, max), most = list[0]?.[1] || 1;
    return list.map(([k, v]) => ({ key: k, name: THEMES[k][lang === 'en' ? 1 : 0], share: v / most }));
  }
  return { features, recommend, portrait };
})();
if (typeof module !== 'undefined') module.exports = Taste;
