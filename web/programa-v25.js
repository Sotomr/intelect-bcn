/* Vivere et Cogitare BCN, programa setmanal (v25) */
(() => {
  'use strict';
  const baseEvents = Array.isArray(window.INTELECT?.events) ? window.INTELECT.events.slice() : [];
  const basePlaces = { ...(window.INTELECT_PLACES || {}), ...(window.INTELECT?.places || {}) };
  const D = { events: baseEvents.slice() };
  let places = { ...basePlaces };
  const SAVE_KEY = 'intelect-saved-v10';
  const LANG_KEY = 'intelect-lang';
  const TZ = 'Europe/Madrid';
  // The data lives in this site's own GitHub repository: on <owner>.github.io/<repo>/
  // read both from the address, so renaming the repository never breaks the app.
  const REPO = (() => {
    const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
    const name = location.pathname.split('/').filter(Boolean)[0] || '';
    return owner && /^[A-Za-z0-9._-]+$/.test(name) ? `${owner}/${name}` : 'Sotomr/vivere-et-cogitare-bcn';
  })();
  const RAW = `https://raw.githubusercontent.com/${REPO}/refs/heads/`;
  const API = `https://api.github.com/repos/${REPO}/contents/`;

  /* ── Texts ── */
  const T = {
    ca: {
      skip: 'Salta al programa', views: 'Vistes', filters: 'Filtres',
      navList: 'Programa', navSaved: 'Desats', navFind: 'Cerca', findHint: 'Tema, lloc, ponent…', findNone: q => `Res amb «${q}».`, close: 'Tanca', webVersion: 'Versió web', navExpo: 'Exposicions',
      navCal: 'Calendari', navScience: 'Ciència', navGroups: 'Grups',
      expoClosing: 'Tanquen aviat', expoOpen: 'Obertes ara', expoSoon: 'Properament',
      expoOpens: 'Inaugura', expoLast: 'Últim dia',
      expoEmpty: 'No s’ha pogut carregar la llista d’exposicions.',
      days: ['dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.', 'dg.'],
      daysLong: ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'],
      months: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
      monthOf: m => (/^[aeiou]/.test(m) ? 'd’' : 'de ') + m,
      count: n => `${n} ${n === 1 ? 'activitat' : 'activitats'}`,
      loading: 'Carregant el programa…', whenLabel: 'Quan', orgLabel: 'Organitza',
      navMore: 'Més', tomorrow: 'Demà',
      weekGo: 'Setmana següent', weekBack: 'Setmana anterior',
      checked: d => `Fonts revisades automàticament el ${d}.`, lastKnown: 'Última dada confirmada. Comprova l’anunci original.', cacheNotice: 'No s’ha pogut actualitzar tota l’agenda. Algunes activitats provenen de l’última còpia verificada.', doors: h => `Obertura de portes a les ${h}.`, today: 'Avui', todayShort: 'avui',
      tags: { ideas: 'Idees', ciencia: 'Ciència', tech: 'Tecnologia', cultura: 'Cultura' },
      tbc: 'Hora per confirmar',
      dayHead: (d, m) => `${d} ${m}`,
      empty: 'No hi ha activitats amb aquests filtres.', reset: 'Mostra-ho tot',
      save: 'Desa', unsave: 'Treu de desats',
      when: (wd, d, m, s, e) => `${cap(wd)} ${d} ${T.ca.monthOf(m)}${s ? (e ? `, de ${s} a ${e}` : `, a les ${s}`) : ''}`,
      place: 'Lloc', language: 'Idioma', price: 'Entrada', note: 'Nota',
      kinds: { lectura: 'Club de lectura', cineforo: 'Cinefòrum', dialogo: 'Debat', laboratorio: 'Laboratori', charla: 'Xerrada', proyeccion: 'Projecció', taller: 'Taller', congreso: 'Congrés' },
      topics: { 'Literatura': 'Literatura', 'Política e historia': 'Política i història', 'Filosofía': 'Filosofia', 'Cine y medios': 'Cinema i mitjans', 'IA y datos': 'IA i dades', 'Ingeniería': 'Enginyeria', 'Empresa y producto': 'Empresa i producte', 'Ciencia': 'Ciència', 'Ciudad y arquitectura': 'Ciutat i arquitectura', 'Arte y fotografía': 'Art i fotografia', 'Economía': 'Economia', 'Ciencia y sociedad': 'Ciència i societat', 'Arte y sociedad': 'Art i societat', 'Economía e historia': 'Economia i història', 'Música y sonido': 'Música i so', 'Política y economía': 'Política i economia', 'Ideas y cultura': 'Idees i cultura' },
      langs: [[/castellano/gi, 'castellà'], [/catal[aá]n/gi, 'català'], [/ingl[eé]s/gi, 'anglès'], [/subt[ií]tulos en/gi, 'subtítols en'], [/franc[eé]s/gi, 'francès']],
      title: 'Vivere et Cogitare, programa de la setmana',
      days7: 'Dies', navForYou: 'Recomanat', suggested: 'Recomanat', recoEmpty: 'Encara no hi ha recomanacions.', learnHint: 'Desa el que t’agradi i la tria s’hi anirà assemblant.',
      learnt: n => n === 1 ? 'Après d’1 activitat desada.' : `Après de ${n} activitats desades.`, like: x => `Com «${x}»`, notForMe: 'No m’interessa',
      sciPlaces: 'llocs<br>a seguir', grpHead: 'grups<br>locals', emptySaved: 'Aquí hi trobaràs el que desis.', offline: 'No s’ha pogut carregar el programa.',
      web: 'Web', route: 'Com arribar-hi', toCalendar: 'Al calendari',
    },
    en: {
      skip: 'Skip to programme', views: 'Views', filters: 'Filters',
      navList: 'Programme', navSaved: 'Saved', navFind: 'Search', findHint: 'Topic, place, speaker…', findNone: q => `Nothing for “${q}”.`, close: 'Close', webVersion: 'Web version', navExpo: 'Exhibitions',
      navCal: 'Calendar', navScience: 'Science', navGroups: 'Groups',
      expoClosing: 'Closing soon', expoOpen: 'On now', expoSoon: 'Opening soon',
      expoOpens: 'Opens', expoLast: 'Last day',
      expoEmpty: 'The exhibitions list could not be loaded.',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      daysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      count: n => `${n} ${n === 1 ? 'event' : 'events'}`,
      loading: 'Loading the programme…', whenLabel: 'When', orgLabel: 'Organiser',
      navMore: 'More', tomorrow: 'Tomorrow',
      weekGo: 'Next week', weekBack: 'Previous week',
      checked: d => `Sources checked automatically on ${d}.`, lastKnown: 'Last confirmed listing. Check the original announcement.', cacheNotice: 'The full programme could not be refreshed. Some listings are from the last verified copy.', doors: h => `Doors open at ${h}.`, today: 'Today', todayShort: 'today',
      tags: { ideas: 'Ideas', ciencia: 'Science', tech: 'Tech', cultura: 'Culture' },
      tbc: 'Time to be confirmed',
      dayHead: (d, m) => `${m} ${d}`,
      empty: 'No events match these filters.', reset: 'Show everything',
      save: 'Save', unsave: 'Remove from saved',
      when: (wd, d, m, s, e) => `${wd}, ${m} ${d}${s ? (e ? `, ${s} to ${e}` : ` at ${s}`) : ''}`,
      place: 'Venue', language: 'Language', price: 'Admission', note: 'Note',
      kinds: { lectura: 'Book club', cineforo: 'Film forum', dialogo: 'Debate', laboratorio: 'Lab', charla: 'Talk', proyeccion: 'Screening', taller: 'Workshop', congreso: 'Conference' },
      topics: { 'Literatura': 'Literature', 'Política e historia': 'Politics and history', 'Filosofía': 'Philosophy', 'Cine y medios': 'Film and media', 'IA y datos': 'AI and data', 'Ingeniería': 'Engineering', 'Empresa y producto': 'Business and product', 'Ciencia': 'Science', 'Ciudad y arquitectura': 'City and architecture', 'Arte y fotografía': 'Art and photography', 'Economía': 'Economics', 'Ciencia y sociedad': 'Science and society', 'Arte y sociedad': 'Art and society', 'Economía e historia': 'Economics and history', 'Música y sonido': 'Music and sound', 'Política y economía': 'Politics and economics', 'Ideas y cultura': 'Ideas and culture' },
      langs: [[/castellano/gi, 'Spanish'], [/catal[aá]n/gi, 'Catalan'], [/ingl[eé]s/gi, 'English'], [/subt[ií]tulos en/gi, 'subtitles in'], [/franc[eé]s/gi, 'French']],
      title: 'Vivere et Cogitare, this week’s programme',
      days7: 'Days', navForYou: 'For you', suggested: 'For you', recoEmpty: 'No recommendations yet.', learnHint: 'Save what you like and the selection will follow.',
      learnt: n => n === 1 ? 'Learnt from 1 saved event.' : `Learnt from ${n} saved events.`, like: x => `Like “${x}”`, notForMe: 'Not for me',
      sciPlaces: 'places<br>to follow', grpHead: 'local<br>groups', emptySaved: 'What you save will be here.', offline: 'The programme could not be loaded.',
      web: 'Website', route: 'Directions', toCalendar: 'Add to calendar',
    },
  };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  let lang;
  try { lang = localStorage.getItem(LANG_KEY); } catch {}
  const qLang = new URLSearchParams(location.search).get('lang');
  if (qLang === 'ca' || qLang === 'en') lang = qLang;
  if (lang !== 'en') lang = 'ca';
  const t = () => T[lang];

  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Data comes with interpuncts and dashes as separators; show them as plain commas.
     A middle dot between letters is the Catalan l·l (col·loqui, Vil·la), not a separator. */
  const clean = s => String(s ?? '').replace(/\s+·\s+|\s+·|·\s+/g, ', ').replace(/\s+[—–]\s+/g, ', ').replace(/\s+\/\s+/g, ', ').replace(/,\s*,/g, ',').trim();
  // The app speaks Catalan or English. Titles stay as published, but a description, price or
  // note written in Spanish is left out. A plain word count: no translation, no cost.
  const ES = /(?<!\p{L})(?:los|las|con|y|para|por|del|una|es|se|su|el|en|qué|cómo|más|también|desde|hasta|sin|gratuit[oa]|gratis|previ[ao]|libre|consultar)(?!\p{L})|ci[oó]n(?!\p{L})|ñ/giu;
  const CA = /(?<!\p{L})(?:els|les|amb|i|per|dels|què|és|més|també|aquest|aquesta|des|fins|sense|una|del|es|el|en|gratuït|prèvia|lliure)(?!\p{L})|ció(?!\p{L})|(?<!\p{L})[ldsn]['’]|ç|l·l/giu;
  const own = s => { const x = clean(s), es = (x.match(ES) || []).length; return es && es > (x.match(CA) || []).length ? '' : x; };
  const langText = s => { let out = clean(s); t().langs.forEach(([re, v]) => { out = out.replace(re, v); }); return cap(out); };

  const ymd = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  let TODAY = ymd.format(new Date());
  const toDate = s => new Date(s + 'T12:00:00Z');
  const iso = d => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const wdIndex = s => (toDate(s).getUTCDay() + 6) % 7;
  const mondayOf = s => addDays(s, -wdIndex(s));
  const dayNum = s => toDate(s).getUTCDate();
  const month = s => t().months[toDate(s).getUTCMonth()];
  const year = s => toDate(s).getUTCFullYear();

  const GROUP_KEYS = ['todos', 'ideas', 'ciencia', 'tech', 'cultura'];
  const groupOf = (topic, title) => {
    const s = String(topic || '').toLowerCase();
    // Public programmes can pair astronomy with cinema without making it a film event.
    if (/ciencia|ciència|ingenier|enginyer|física|matemát|matemàt|universo/.test(s)
      || /astronom[ií]|astrof[ií]sic|radioastronom|cosmolog/i.test(title || '')) return 'ciencia';
    if (/ia y datos|empresa|producto|tech/.test(s)) return 'tech';
    if (/literatura|cine|arte|música|ciudad|arquitect|medios/.test(s)) return 'cultura';
    return 'ideas';
  };

  const ev = e => ({
    id: e[0], date: e[1], start: e[2] || '', end: e[3] || '', title: e[4] || '', org: e[5] || '',
    kind: e[6] || '', topic: e[7] || '', place: e[8] || '', lang: e[9] || '', price: e[10] || '',
    desc: e[11] || '', url: e[12] || '', extra: e[13] || {},
  });
  const placeOf = key => {
    const p = places[key];
    if (Array.isArray(p)) return { name: p[0] || '', addr: p[1] || '', area: p[2] || '', lat: p[3], lng: p[4] };
    return { name: typeof key === 'string' ? key : '', addr: '', area: '' };
  };
  const kindLabel = k => t().kinds[k] || k;
  const topicLabel = k => t().topics[k] || k;

  /* ── Curated public directories: where science happens, and groups worth following.
     `match` is tested against an event's organiser and venue to show its next date. ── */
  const SCIENCE_PLACES = [
    { name: 'ICCUB, Institut de Ciències del Cosmos (UB)', match: /iccub|ciencies del cosmos|facultat de fisica/, url: 'https://icc.ub.edu/events',
      ca: 'Col·loquis i seminaris de cosmologia, astrofísica i física de partícules a la Facultat de Física.', en: 'Colloquia and seminars on cosmology, astrophysics and particle physics at the Physics Faculty.' },
    { name: 'Centre de Recerca Matemàtica', match: /centre de recerca matematica/, url: 'https://www.crm.cat/events-calendar/',
      ca: 'Cursos, seminaris i col·loquis de matemàtiques, també sobre IA, al campus de Bellaterra.', en: 'Maths courses, seminars and colloquia, AI included, on the Bellaterra campus.' },
    { name: 'ICREA', match: /icrea/, url: 'https://www.icrea.cat/agenda/',
      ca: 'Col·loquis en què investigadors ICREA expliquen recerca de frontera.', en: 'Colloquia where ICREA researchers explain frontier research.' },
    { name: 'IFAE, Institut de Física d’Altes Energies', match: /ifae/, url: 'https://indico.ifae.es/category/14/',
      ca: 'Seminaris i workshops de física de partícules i astrofísica a la UAB.', en: 'Particle physics and astrophysics seminars and workshops at UAB.' },
    { name: 'ICFO, Institut de Ciències Fotòniques', match: /icfo/, url: 'https://www.icfo.eu/',
      ca: 'Fotònica i tecnologies quàntiques a Castelldefels. La seva web no es deixa llegir automàticament: la revisa l’agent editorial.', en: 'Photonics and quantum technologies in Castelldefels. Its site blocks automatic reading, so the editorial agent checks it.' },
    { name: 'Barcelona Supercomputing Center', match: /supercomputing|\bbsc\b/, url: 'https://www.bsc.es/',
      ca: 'Supercomputació, IA i computació quàntica. També la revisa l’agent editorial.', en: 'Supercomputing, AI and quantum computing. Also checked by the editorial agent.' },
    { name: 'ASTER, Agrupació Astronòmica de Barcelona', match: /aster\b|agrupacio astronomica/, url: 'https://aster.cat/events/',
      ca: 'Conferències d’astronomia i observacions amb telescopi a la seu de l’avinguda del Tibidabo.', en: 'Astronomy lectures and telescope nights at its base on Avinguda del Tibidabo.' },
    { name: 'Centre Cívic Vil·la Urània', match: /urania/, url: 'https://ajuntament.barcelona.cat/ccivics/vil.laurania',
      ca: 'La casa i observatori de Josep Comas i Solà, amb xerrades de divulgació d’astronomia i ciència.', en: 'Josep Comas i Solà’s house and observatory, with astronomy and science talks.' },
    { name: 'Museu de Ciències Naturals', match: /museu de ciencies|museu blau/, url: 'https://museuciencies.cat/',
      ca: 'Conferències i activitats per a adults al Museu Blau.', en: 'Lectures and adult activities at the Museu Blau.' },
    { name: 'Cafès Científics UB', match: /cafes cientifics/, url: 'https://lanitdelarecerca.cat/',
      ca: 'Investigadors de la UB expliquen la seva recerca de manera propera, amb preguntes al final.', en: 'UB researchers explain their work informally, with questions at the end.' },
  ];
  const GROUPS = [
    { name: 'Begudes amb Classe', match: /begudes/, url: 'https://begudesambclasse.cat/',
      ca: 'Una classe magistral en un bar històric, en català, amb torn de preguntes. Anuncien les sessions a Instagram.', en: 'A masterclass in a historic bar, in Catalan, with questions. Sessions are announced on Instagram.' },
    { name: 'Club Tocqueville', match: /tocqueville/, url: 'https://clubtocqueville.com/events',
      ca: 'Seminaris i xerrades de pensament polític i econòmic, a Barcelona i Madrid.', en: 'Seminars and talks on political and economic thought, in Barcelona and Madrid.' },
    { name: 'Youth Economic Circle', match: /youth economic/, url: 'https://www.youtheconomiccircle.com/',
      ca: 'Joves professionals que es troben en sopars i xerrades sobre economia, política i empresa.', en: 'Young professionals meeting over dinners and talks on economics, politics and business.' },
    { name: 'Deep Dive Lectures', match: /deep dive/, url: 'https://www.deepdive-lectures.com/',
      ca: 'Conferències d’experts en bars, de ciència i humanitats, amb preguntes al final.', en: 'Expert lectures in bars, on science and the humanities, with questions at the end.' },
    { name: 'LOGOS, filosofia analítica (UB)', match: /logos/, url: 'https://www.ub.edu/grc_logos/activities/',
      ca: 'Grup de recerca de la UB amb seminaris i conferències de filosofia del llenguatge, de la ment i lògica.', en: 'UB research group with seminars and lectures on philosophy of language, mind and logic.' },
    { name: 'AI Safety Barcelona', match: /ai safety/, url: 'https://www.aisbar.org/',
      ca: 'Trobades sobre la seguretat i l’alineament dels sistemes d’IA.', en: 'Meetings on the safety and alignment of AI systems.' },
    { name: 'AI Tinkerers Barcelona', match: /tinkerers/, url: 'https://barcelona.aitinkerers.org/events',
      ca: 'Demostracions tècniques de gent que construeix productes amb IA.', en: 'Technical demos by people building products with AI.' },
    { name: 'Claude Community Barcelona', match: /claude community/, url: 'https://luma.com/claude-4qpg',
      ca: 'Trobades sobre IA aplicada a la feina amb els models de Claude.', en: 'Meetings on applied AI at work with Claude models.' },
    { name: 'Itnig', match: /itnig/, url: 'https://itnig.net/events/',
      ca: 'Xerrades sobre empresa, producte i inversió amb fundadors i inversors.', en: 'Talks on business, product and investment with founders and investors.' },
  ];

  let saved;
  try { saved = new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]')); } catch { saved = new Set(); }
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify([...saved])); } catch {} };

  // Lists run to the last day with data; the strip shows the seven days around the reader.
  const WEEK_DAYS = 7;
  const state = { view: 'lista', group: 'todos', week: 0, q: '', from: 'lista' };
  let ready = false; // the first load of the public feeds has finished
  let ALL = [];
  let EXPOS = [];
  let RECO = [];
  // Several slots of one programme on the same day (a course's two sessions, a
  // symposium's talks) share a page: show them as one row with the extra times.
  const sessionKey = e => e.date + '|' + (linkKey(e.extra?.auto?.sourceUrl || e.url) || e.id);
  const load = () => {
    const rows = (D.events || []).map(ev).filter(e => e.date >= TODAY)
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    const first = new Map();
    ALL = [];
    for (const e of rows) {
      const k = sessionKey(e), lead = first.get(k);
      if (lead && e.url) { lead.more.push(e.start); continue; }
      e.more = [];
      first.set(k, e);
      ALL.push(e);
    }
  };
  const weekStart = () => addDays(TODAY, WEEK_DAYS * state.week);
  const listDays = () => [...Array(WEEK_DAYS)].map((_, i) => addDays(weekStart(), i));
  const byGroup = e => state.group === 'todos' || groupOf(e.topic, e.title) === state.group;

  /* ── Static texts ── */
  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t().title;
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t()[el.dataset.t]; });
    document.querySelectorAll('[data-t-label]').forEach(el => el.setAttribute('aria-label', t()[el.dataset.tLabel]));
    $('#q').placeholder = t().findHint;
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  }

  /* ── Views ── */
  const DATED = ['lista', 'guardados', 'ciencia'];       // one still per day, with the day bar
  const FILTERED = ['lista', 'guardados', 'calendari'];
  const viewEl = () => $('#' + ({ lista: 'programa', guardados: 'programa' }[state.view] || state.view));
  let secs = [], here = null;
  const weekOf = d => Math.floor((toDate(d) - toDate(TODAY)) / 864e5 / WEEK_DAYS);
  const short = m => m.slice(0, 3);
  const dayNo = d => Math.round(toDate(d) / 864e5);

  /* The day bar: seven days and two arrows. It stays put; only the marked day changes. */
  function renderBar() {
    const dated = DATED.includes(state.view);
    $('#days').hidden = !dated; $('#topics').hidden = !FILTERED.includes(state.view);
    $('#bar').hidden = $('#days').hidden && $('#topics').hidden;
    document.body.classList.toggle('has-days', dated);
    if (dated) {
      const has = new Set(secs.map(s => s.dataset.at)), days = listDays(), last = secs.length ? weekOf(secs[secs.length - 1].dataset.at) : 0;
      const arrow = (step, off, label) => `<button type="button" class="arrow" data-week="${step}" aria-label="${label}" ${off ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${step < 0 ? 'M14.5 5l-7 7 7 7' : 'M9.5 5l7 7-7 7'}"/></svg></button>`;
      const html = arrow(-1, state.week === 0, t().weekBack) + days.map(d => `<button type="button" class="day" data-day="${d}" ${has.has(d) ? '' : 'disabled'} ${d === here ? 'aria-current="date"' : ''} aria-label="${t().daysLong[wdIndex(d)]} ${t().dayHead(dayNum(d), month(d))}"><i>${d === TODAY ? t().todayShort : t().days[wdIndex(d)].replace('.', '')}</i><b>${dayNum(d)}</b></button>`).join('') + arrow(1, state.week >= last, t().weekGo);
      if ($('#days').painted !== html) { $('#days').innerHTML = html; $('#days').painted = html; }
    }
    $('#topics').innerHTML = GROUP_KEYS.slice(1).map(k => `<button type="button" class="chip ${k}" data-group="${k}" aria-pressed="${state.group === k}">${t().tags[k]}</button>`).join('');
    $('#topics').setAttribute('aria-label', t().filters);
    $('#titular').textContent = t()[NAV[state.view]];
  }
  const NAV = { perati: 'navForYou', lista: 'navList', calendari: 'navCal', ciencia: 'navScience', grups: 'navGroups', expos: 'navExpo', guardados: 'navSaved', cerca: 'navFind' };
  const barBottom = () => Math.max(0, ($('#days').hidden ? $('.top') : $('#days')).getBoundingClientRect().bottom);
  function markDay() {
    if (!DATED.includes(state.view) || !secs.length) return;
    const y = barBottom() + 90;
    let at = secs[0];
    for (const s of secs) { if (s.getBoundingClientRect().top <= y) at = s; else break; }
    if (scrollY > 40 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) at = secs[secs.length - 1];
    if (at.dataset.at === here) return;
    here = at.dataset.at; state.week = weekOf(here); renderBar();
  }
  let ticking = false;
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; markDay(); foldBar(); }); } }, { passive: true });
  /* The mobile bar folds while reading down and comes back on the way up. */
  let turn = 0;
  function foldBar() {
    const y = Math.max(0, scrollY), nav = $('.views'), small = nav.classList.contains('small');
    if (y < 60) { nav.classList.remove('small'); turn = y; return; }
    if (small ? y > turn : y < turn) turn = y;          // still going the same way
    else if (Math.abs(y - turn) > 36) { nav.classList.toggle('small', !small); turn = y; if (!small) setMore(false); }
  }
  // Jumps are cuts, not long scrolls: the page fades in at the new place.
  function goTo(el) {
    const m = $('main');
    if (el && el !== secs[0]) el.scrollIntoView({ block: 'start', behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
    m.classList.remove('cut'); void m.offsetWidth; m.classList.add('cut');
    turn = scrollY;
    markDay();
  }

  /* ── A day: its still, and what is on ── */
  const frame = (seed, n, big, small) => `<div class="frame" data-seed="${seed}" data-n="${n}"><canvas aria-hidden="true"></canvas><h2><b>${big}</b> <span>${small}</span></h2></div>`;
  const dayFrame = (d, n) => frame(dayNo(d), n, dayNum(d), `${esc(cap(d === TODAY ? t().today : d === addDays(TODAY, 1) ? t().tomorrow : t().daysLong[wdIndex(d)]))}<br>${esc(month(d))}`);
  const size = n => n > 5 ? 'h4' : n > 2 ? 'h3' : n > 1 ? 'h2' : 'h1';
  const ICON = { save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16L12 16l-5.5 4z"/></svg>', open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>', no: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
  const saveBtn = e => { const on = saved.has(e.id); return `<button type="button" class="s" data-save="${esc(e.id)}" data-name="${esc(clean(e.title))}" aria-pressed="${on}" aria-label="${on ? t().unsave : t().save}: ${esc(clean(e.title))}" title="${t().save}">${ICON.save}</button>`; };
  const where = e => clean(e.where || placeOf(e.place).name).split(',')[0];
  const groupFor = e => e.pick ? recoGroup(e.pick, null) : groupOf(e.topic, e.title);
  const tint = g => `<span class="mk ${g}"><span class="unseen">${esc(t().tags[g])}</span></span>`;
  function row(e) {
    return `<li class="row" data-row="${esc(e.id)}"><div class="hd">
      <time datetime="${e.date}T${e.start || '00:00'}">${e.start || '–'}</time>${tint(groupFor(e))}
      <div class="tx"><button type="button" class="t" aria-expanded="false">${esc(clean(e.title))}</button><p class="v">${esc(where(e))}${suggested.has(e.id) ? ` <b>${t().suggested}</b>` : ''}</p></div>
      ${saveBtn(e)}<span class="plus" aria-hidden="true">${ICON.open}</span>
    </div><div class="x"><div></div></div></li>`;
  }
  function grouped(list) {
    const by = new Map();
    list.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    return [...by].map(([d, l]) => `<section class="sec ${size(l.length)}" data-at="${d}">${dayFrame(d, l.length)}<div class="on">${`<ol>${l.map(row).join('')}</ol>`}${expoMarks(d)}</div></section>`).join('');
  }
  const none = (text, extra = '') => ready ? `<section class="sec h2 empty">${frame(7, 1, '', '')}<div class="on"><p class="none">${text}</p>${extra}</div></section>` : `<p class="none wait">${t().loading}</p>`;
  const resetBtn = () => state.group === 'todos' ? '' : `<button type="button" class="link" data-reset>${t().reset}</button>`;

  /* ── Exhibitions ── */
  // On the programme, a day names the exhibitions that open or close on it.
  function expoMarks(d) {
    if (!['lista', 'calendari'].includes(state.view) || !['todos', 'cultura'].includes(state.group)) return '';
    const marks = EXPOS.filter(x => (x.start === d && x.start >= TODAY) || x.end === d).slice(0, 3);
    return marks.length ? `<ul class="marks">${marks.map(x => `<li>${x.end === d ? t().expoLast : t().expoOpens} <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a></li>`).join('')}</ul>` : '';
  }
  const expoSection = (head, l, when, seed) => `<section class="sec ${size(l.length)}">${frame(seed, l.length, l.length, esc(head).replace(' ', '<br>'))}<div class="on"><ol>
      ${l.map(x => `<li class="row"><div class="hd ext"><time datetime="${when(x)}">${dayNum(when(x))} ${short(month(when(x)))}</time><div class="tx"><a class="t" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><p class="v">${esc(x.venue)}</p></div></div></li>`).join('')}</ol></div></section>`;
  function renderExpos() {
    if (!EXPOS.length) return none(t().expoEmpty);
    const soonEnd = addDays(TODAY, 14), open = EXPOS.filter(x => x.start <= TODAY);
    return [
      [t().expoClosing, open.filter(x => x.end <= soonEnd), x => x.end, 11],
      [t().expoOpen, open.filter(x => x.end > soonEnd), x => x.end, 23],
      [t().expoSoon, EXPOS.filter(x => x.start > TODAY).sort((a, b) => a.start.localeCompare(b.start)), x => x.start, 38],
    ].filter(([, l]) => l.length).map(s => expoSection(...s)).join('');
  }
  const EXPO_FEED = RAW + 'intelect-feed/current-exhibitions.json';
  const EXPO_API = API + 'current-exhibitions.json?ref=intelect-feed';
  const EXPO_KEY = 'intelect-public-exhibitions-v1', EXPO_MAX_AGE = 9 * 864e5;
  function validExpos(data) {
    const stamp = Date.parse(data?.checked_at);
    if (!data || data.schema_version !== 1 || data.timezone !== TZ || !Array.isArray(data.exhibitions) || data.exhibitions.length > 500
      || !Number.isFinite(stamp) || Date.now() - stamp > EXPO_MAX_AGE) throw new Error('schema');
    return data.exhibitions.filter(x => x && isDay(x.start) && isDay(x.end) && x.end >= TODAY && str(x.title, 200) && httpsUrl(x.url))
      .map(x => ({ title: str(x.title, 200), venue: str(x.venue, 160), start: x.start, end: x.end, url: httpsUrl(x.url) }))
      .sort((a, b) => a.end.localeCompare(b.end));
  }
  async function loadExpos() {
    for (const [url, headers] of [[EXPO_FEED], [EXPO_API, { Accept: 'application/vnd.github.raw+json' }]]) {
      try {
        const data = await getJson(url, headers);
        EXPOS = validExpos(data);
        try { localStorage.setItem(EXPO_KEY, JSON.stringify(data)); } catch {}
        return;
      } catch {}
    }
    try { EXPOS = validExpos(JSON.parse(localStorage.getItem(EXPO_KEY) || 'null')); } catch { EXPOS = []; }
  }

  /* ── For you: picks scored against the reader's profile on the server (recommend.py) ── */
  // A pick that is also on the programme opens its card and can be saved; otherwise it links out.
  function recoEvent(p) {
    const key = linkKey(p.url);
    return ALL.find(e => e.date === p.date && (linkKey(e.extra?.auto?.sourceUrl || e.url) === key || norm(e.title) === norm(p.title)));
  }
  // Picks carry no topic of their own: use the matching programme event, else the pick's reasons.
  function recoGroup(p, e) {
    if (e) return groupOf(e.topic, e.title);
    const why = p.reasons.map(r => r.ca).join(' ').toLowerCase();
    if (/tecnolog|\bia\b|intel·ligència artificial|dades/.test(why)) return 'tech';
    return groupOf(why, p.title);
  }
  /* ── Recommended: the day's server picks, re-ranked on this device by what the reader saves (taste.js) ── */
  const TASTE_KEY = 'intelect-taste-v1';
  let taste;
  try { taste = JSON.parse(localStorage.getItem(TASTE_KEY) || '{}') || {}; } catch { taste = {}; }
  let suggested = new Set(), PICKS = [];
  const tasteEvent = e => ({ id: e.id, date: e.date, title: clean(e.title), org: e.org, venue: clean(e.where || placeOf(e.place).name).split(',')[0], topic: e.topic ? topicLabel(e.topic) + ' ' + e.topic : '', kind: e.kind || '', desc: e.desc || e.pick?.summary || PICK_OF.get(e.id)?.summary || '', group: groupFor(e) });
  function learn(e, k) {
    if (k === 0) delete taste[e.id];
    else taste[e.id] = { k, at: Date.now(), title: clean(e.title), f: Taste.features(tasteEvent(e)) };
    // The latest 300 are plenty to describe a taste.
    const ids = Object.keys(taste);
    if (ids.length > 300) ids.sort((a, b) => taste[a].at - taste[b].at).slice(0, ids.length - 300).forEach(id => delete taste[id]);
    try { localStorage.setItem(TASTE_KEY, JSON.stringify(taste)); } catch {}
  }
  // Saves made before this existed count too, while their event is still listed.
  const catchUp = () => ALL.forEach(e => { if (saved.has(e.id) && !(taste[e.id]?.k === 1)) learn(e, 1); });
  let PICK_OF = new Map();
  function candidates() {
    const best = Math.max(1, ...RECO.map(p => p.score)), last = addDays(TODAY, 60);
    PICK_OF = new Map();
    const extra = [];
    RECO.filter(p => p.date >= TODAY).forEach(p => {
      const e = recoEvent(p);
      if (e) { if (!PICK_OF.has(e.id)) PICK_OF.set(e.id, p); }
      else extra.push({ id: 'pick-' + linkKey(p.url) + p.date, date: p.date, start: p.time, end: '', title: p.title, org: p.organizer, where: p.venue, desc: p.summary, url: p.url, extra: {}, pick: p });
    });
    return [...ALL.filter(e => e.date <= last), ...extra].map(e => ({ e, prior: (e.pick || PICK_OF.get(e.id))?.score / best || 0 }));
  }
  function rank() {
    const all = candidates(), by = new Map(all.map(({ e }) => [e.id, e]));
    catchUp();
    PICKS = Taste.recommend(all.map(({ e, prior }) => ({ ...tasteEvent(e), prior })), taste).map(r => ({ ...by.get(r.id), like: r.like }))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.start || '').localeCompare(b.start || ''));
    suggested = new Set(PICKS.map(e => e.id));
  }
  function renderReco() {
    const liked = Object.values(taste).filter(s => s.k > 0);
    if (!PICKS.length) return none(t().recoEmpty);
    const mine = Taste.portrait(liked.length ? liked.map(s => ({ f: s.f, w: s.k })) : PICKS.map(e => ({ f: Taste.features(tasteEvent(e)), w: 1 })), lang);
    const colour = { ia: 'tech', software: 'tech', startups: 'tech', maths: 'ciencia', physics: 'ciencia', astro: 'ciencia', bio: 'ciencia', earth: 'ciencia', cinema: 'cultura', books: 'cultura', arts: 'cultura' };
    return `<div class="mine"><p class="taste">${mine.map(m => `<span class="${colour[m.key] || 'ideas'}" style="--w:${m.share.toFixed(2)}">${esc(m.name)}</span>`).join(' ')}</p>
      <p class="learn">${liked.length ? t().learnt(liked.filter(s => s.k === 1).length) : t().learnHint}</p></div>`
      + PICKS.map(e => {
        const p = e.pick || PICK_OF.get(e.id), text = own(e.desc) || own(p?.summary), why = e.like ? t().like(e.like) : (p?.reasons || []).slice(0, 2).map(r => r[lang] || r.ca).join(', ');
        return `<section class="sec h2 pick">${dayFrame(e.date, 5)}<div class="on"><div class="row" data-row="${esc(e.id)}"><div class="hd">
          ${tint(groupFor(e))}<div class="tx"><button type="button" class="t" aria-expanded="false">${esc(clean(e.title))}</button>
          <p class="v">${esc([e.start, where(e)].filter(Boolean).join(', '))}</p>${text ? `<p class="sum">${esc(text)}</p>` : ''}${why ? `<p class="why">${esc(why)}</p>` : ''}</div>
          ${saveBtn(e)}<button type="button" class="no" data-no="${esc(e.id)}" aria-label="${t().notForMe}: ${esc(clean(e.title))}" title="${t().notForMe}">${ICON.no}</button></div><div class="x"><div></div></div></div></div></section>`;
      }).join('');
  }
  const RECO_FEED = RAW + 'intelect-feed/recommendations.json';
  const RECO_API = API + 'recommendations.json?ref=intelect-feed';
  const RECO_KEY = 'intelect-public-recommendations-v1', RECO_MAX_AGE = 4 * 864e5;
  function validReco(data) {
    const stamp = Date.parse(data?.generated_at);
    if (!data || data.schema_version !== 1 || data.timezone !== TZ || !Array.isArray(data.picks) || data.picks.length > 40
      || !Number.isFinite(stamp) || Date.now() - stamp > RECO_MAX_AGE) throw new Error('schema');
    return data.picks.filter(p => p && isDay(p.date) && p.date >= TODAY && str(p.title, 200) && httpsUrl(p.url))
      .map(p => ({ title: str(p.title, 200), organizer: str(p.organizer, 140), venue: str(p.venue, 170), date: p.date,
        time: isTime(p.time), url: httpsUrl(p.url), highlight: p.highlight === true, summary: str(p.summary, 300),
        score: Number.isFinite(p.score) && p.score > 0 ? p.score : p.highlight ? 9 : 6,
        sessions: Number.isInteger(p.sessions) && p.sessions > 0 ? p.sessions : 1,
        reasons: (Array.isArray(p.reasons) ? p.reasons : []).slice(0, 3).filter(r => r && str(r.ca, 40)).map(r => ({ ca: str(r.ca, 40), en: str(r.en, 40) || str(r.ca, 40) })) }));
  }
  async function loadReco() {
    for (const [url, headers] of [[RECO_FEED], [RECO_API, { Accept: 'application/vnd.github.raw+json' }]]) {
      try {
        const data = await getJson(url, headers);
        RECO = validReco(data);
        try { localStorage.setItem(RECO_KEY, JSON.stringify(data)); } catch {}
        return;
      } catch {}
    }
    try { RECO = validReco(JSON.parse(localStorage.getItem(RECO_KEY) || 'null')); } catch { RECO = []; }
  }

  function renderList() {
    if (state.view === 'guardados') {
      const list = ALL.filter(e => saved.has(e.id)).filter(byGroup);
      return list.length ? grouped(list) : none(state.group === 'todos' ? t().emptySaved : t().empty, resetBtn());
    }
    const list = ALL.filter(byGroup);
    return list.length ? grouped(list) : none(ALL.length ? t().empty : t().offline, resetBtn());
  }

  /* ── Search: every word has to appear in the title, organiser, place, topic or description ── */
  const findable = new WeakMap();
  function renderFind() {
    const words = norm(state.q).split(' ').filter(Boolean);
    const hit = (x, parts) => { if (!findable.has(x)) findable.set(x, norm(parts().join(' '))); const s = findable.get(x); return words.every(w => s.includes(w)); };
    const list = ALL.filter(e => hit(e, () => [clean(e.title), e.org, e.where || placeOf(e.place).name, e.topic, e.topic && topicLabel(e.topic), e.desc])).slice(0, 80);
    const shows = EXPOS.filter(x => hit(x, () => [x.title, x.venue]));
    return list.length || shows.length ? grouped(list) + (shows.length ? expoSection(t().navExpo, shows, x => x.end, 23) : '') : none(esc(t().findNone(state.q.trim())));
  }

  /* ── Calendar: three months ahead, a day's events below the grid ── */
  const CAL_DAYS = 92;
  const lastCal = () => addDays(TODAY, CAL_DAYS - 1);
  let calDay = null, calPicked = false;
  const calVisible = () => ALL.filter(e => e.date <= lastCal()).filter(byGroup);
  function calMonths() {
    const months = [];
    for (let m = TODAY.slice(0, 7); m <= lastCal().slice(0, 7);) {
      months.push(m);
      const d = toDate(m + '-01'); d.setUTCMonth(d.getUTCMonth() + 1); m = iso(d).slice(0, 7);
    }
    return months;
  }
  function renderCal() {
    const by = new Map();
    calVisible().forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    // Until the reader picks a day, show the first day that has something on.
    if (!calPicked || !calDay || calDay < TODAY || calDay > lastCal()) calDay = [...by.keys()][0] || TODAY;
    const head = t().days.map(d => `<span aria-hidden="true">${esc(d.replace('.', ''))}</span>`).join('');
    const grid = calMonths().filter(m => [...by.keys()].some(d => d.startsWith(m))).map(m => {
      const first = m + '-01', end = toDate(first); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
      // In the current month, start at this week's Monday: past weeks are noise.
      const from = m === TODAY.slice(0, 7) && mondayOf(TODAY) > first ? dayNum(mondayOf(TODAY)) : 1;
      const cells = [...Array(from === 1 ? wdIndex(first) : 0)].map(() => '<span></span>');
      for (let i = from; i <= end.getUTCDate(); i++) {
        const d = m + '-' + String(i).padStart(2, '0'), n = (by.get(d) || []).length;
        cells.push(`<button type="button" class="cal${n ? ' busy' + (n > 7 ? 3 : n > 3 ? 2 : 1) : ''}${d === TODAY ? ' now' : ''}" data-cal="${d}" aria-pressed="${d === calDay}" aria-label="${esc(`${t().daysLong[wdIndex(d)]} ${i}, ${t().count(n)}`)}" ${n ? '' : 'disabled'}>${i}</button>`);
      }
      return `<section class="month"><h2>${esc(cap(month(first)))}</h2><div class="grid">${head}${cells.join('')}</div></section>`;
    }).join('');
    return `<div class="months">${grid}</div><div id="cal-day">${by.get(calDay) ? grouped(by.get(calDay)) : ''}</div>`;
  }

  /* ── Science and Groups: live events plus a curated directory ── */
  const nextFor = (re, list) => list.find(e => re.test(norm(e.org + ' ' + placeOf(e.place).name)));
  function dirRow(item, list, brief) {
    const e = nextFor(item.match, list);
    return `<li class="row dir"${e ? ` data-row="${esc(e.id)}"` : ''}><div class="hd ext">
      <time${e ? ` datetime="${e.date}"` : ''}>${e ? esc(t().dayHead(dayNum(e.date), short(month(e.date)))) : ''}</time>
      <div class="tx"><a class="t" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.name)}</a>${brief ? '' : `<p class="v">${esc(item[lang] || item.ca)}</p>`}
        ${e ? `<button type="button" class="link" data-toggle aria-expanded="false">${esc(clean(e.title))}</button>` : ''}</div>
    </div>${e ? '<div class="x"><div></div></div>' : ''}</li>`;
  }
  const sciEvents = () => ALL.filter(e => e.date <= lastCal() && groupOf(e.topic, e.title) === 'ciencia');
  function renderScience() {
    const list = sciEvents();
    return `${list.length ? grouped(list) : none(t().empty)}<section class="sec h3">${frame(52, 6, SCIENCE_PLACES.length, t().sciPlaces)}<div class="on"><ol>${SCIENCE_PLACES.map(x => dirRow(x, list, true)).join('')}</ol></div></section>`;
  }
  function renderGroups() {
    const list = ALL.filter(e => e.date <= lastCal());
    return `<section class="sec h4">${frame(64, 4, GROUPS.length, t().grpHead)}<div class="on"><ol>${GROUPS.map(x => dirRow(x, list)).join('')}</ol></div></section>`;
  }

  /* ── Detail: opens inside its own row ── */
  let openRow = null;
  const eventOf = id => PICKS.find(e => e.id === id) || ALL.find(e => e.id === id);
  const mapsUrl = (e, p) => {
    // Keep the room in the detail, out of the street address sent to Maps.
    const name = e.where || p.name || '', destination = name.replace(/ · Aula [A-Z]?\d+(?:[.-]\d+)?[A-Z]?$/i, '');
    return p.addr || destination ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([destination, p.addr, /\bBarcelona$/i.test(p.addr || destination) ? '' : 'Barcelona'].filter(Boolean).join(', ')) : '';
  };
  function detail(e, dir) {
    const p = placeOf(e.place), auto = e.extra?.auto, maps = mapsUrl(e, p), name = clean(e.where || p.name), pick = e.pick || PICK_OF.get(e.id);
    const extra = Object.entries(e.extra || {}).filter(([k, v]) => typeof v === 'string' && v && !/label|status/i.test(k)).slice(0, 2).map(([, v]) => own(v)).filter(Boolean);
    if (auto?.doors) extra.unshift(t().doors(auto.doors));
    if (auto?.lastKnown) extra.push(t().lastKnown);
    const hours = [e.start && e.end ? `${e.start}–${e.end}` : e.start || t().tbc, ...(e.more || []).filter(Boolean)].join(', ');
    const facts = [
      [t().whenLabel, !dir && e.start && hours === e.start ? '' : dir ? `${t().when(t().daysLong[wdIndex(e.date)], dayNum(e.date), month(e.date), '', '')}, ${hours}` : hours],
      [t().place, [name, clean(p.addr), p.area].filter(Boolean).join(', ')],
      [t().orgLabel, norm(e.org) === norm(name) ? '' : clean(e.org)], [t().language, e.lang ? langText(e.lang) : ''], [t().price, own(e.price)],
      ...extra.map(v => [t().note, v]),
    ].filter(([, v]) => v);
    const desc = state.view === 'perati' ? '' : (own(e.desc) || own(pick?.summary));
    return `${desc ? `<p class="desc">${esc(desc)}</p>` : ''}
      <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <p class="acts">${e.url ? `<a class="main" href="${esc(e.url)}" target="_blank" rel="noopener" data-went>${t().web}</a>` : ''}${maps ? `<a href="${esc(maps)}" target="_blank" rel="noopener" data-went>${t().route}</a>` : ''}<button type="button" data-ics>${t().toCalendar}</button></p>`;
  }
  function toggleRow(r, force) {
    const mark = (el, on) => { el.classList.toggle('on-row', on); el.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', on); };
    const on = force ?? !r.classList.contains('on-row');
    // Opening one keeps the others as they are: nothing above the reader's finger moves.
    const e = on && eventOf(r.dataset.row);
    openRow = e ? { id: r.dataset.row, dir: r.classList.contains('dir') } : null;
    if (e) r.querySelector('.x > div').innerHTML = detail(e, openRow.dir);
    mark(r, !!e);
  }
  // Barcelona wall-clock time to UTC, so the file is right on any device.
  function utcStamp(date, time) {
    const guess = Date.parse(`${date}T${time}:00Z`);
    const wall = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, dateStyle: 'short', timeStyle: 'medium' }).format(guess);
    return new Date(guess - (Date.parse(wall.replace(' ', 'T') + 'Z') - guess)).toISOString().replace(/[-:]|\.\d{3}/g, '');
  }
  function saveIcs(e) {
    const p = placeOf(e.place), text = s => String(s).replace(/([,;\\])/g, '\\$1').replace(/\s*\n\s*/g, ' ');
    const day = s => s.replace(/-/g, '');
    const when = e.start ? [`DTSTART:${utcStamp(e.date, e.start)}`, e.end ? `DTEND:${utcStamp(e.date, e.end)}` : 'DURATION:PT1H30M']
      : [`DTSTART;VALUE=DATE:${day(e.date)}`, `DTEND;VALUE=DATE:${day(addDays(e.date, 1))}`];
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vivere et Cogitare//CA', 'BEGIN:VEVENT', `UID:${encodeURIComponent(e.id)}-${e.date}@vivere-et-cogitare`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, '')}`, ...when, `SUMMARY:${text(clean(e.title))}`,
      `LOCATION:${text([clean(e.where || p.name), clean(p.addr)].filter(Boolean).join(', '))}`, e.url ? `URL:${e.url}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' }));
    a.download = 'vivere-et-cogitare.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ── Render ── */
  function updateSavedCount() {
    const n = ALL.filter(e => saved.has(e.id)).length;
    const c = $('#saved-count'); c.textContent = n; c.hidden = !n;
  }
  const VIEWS = { lista: renderList, guardados: renderList, perati: renderReco, expos: renderExpos, calendari: renderCal, ciencia: renderScience, grups: renderGroups, cerca: renderFind };
  // Paint the view's list; an unchanged list keeps its open row and its place.
  function paint() {
    const el = viewEl(), html = VIEWS[state.view]();
    if (el.painted !== html) {
      el.innerHTML = html; el.painted = html;
      if (openRow) {
        const r = [...el.querySelectorAll('.row[data-row]')].find(x => x.dataset.row === openRow.id && x.classList.contains('dir') === openRow.dir);
        if (r) toggleRow(r, true);
      }
      Cortina.frames(el);
    }
    secs = [...el.querySelectorAll('.sec[data-at]')];
  }
  function render() {
    applyStatic();
    rank();
    const el = viewEl();
    document.querySelectorAll('main > .view').forEach(s => { s.hidden = s !== el; if (s.hidden) { s.innerHTML = ''; s.painted = null; } });
    const at = state.view === 'cerca' ? state.from : state.view, inMore = !['lista', 'perati', 'guardados'].includes(at);
    document.querySelectorAll('.views [data-view]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.view === at); b.classList.toggle('at', b.dataset.view === at); });
    $('#more').classList.toggle('at', inMore);
    $('.tabs').style.setProperty('--at', inMore ? 3 : ['lista', 'perati', 'guardados'].indexOf(at));
    paint();
    if (!secs.some(s => s.dataset.at === here)) { const s = secs.find(x => here && x.dataset.at >= here) || secs[0]; here = s ? s.dataset.at : null; }
    state.week = here ? Math.max(0, weekOf(here)) : 0;
    renderBar();
    updateSavedCount();
    renderChecked();
  }
  function goWeek(step) {
    const week = Math.max(0, state.week + step), start = addDays(TODAY, WEEK_DAYS * week);
    let sec = secs.find(s => s.dataset.at >= start);
    if (step < 0) {
      // Skip weeks with nothing on: land on the first day of the closest earlier one.
      const last = secs.filter(s => weekOf(s.dataset.at) <= week).pop();
      if (last) sec = secs.find(s => weekOf(s.dataset.at) === weekOf(last.dataset.at));
    }
    if (sec) goTo(sec);
  }

  /* ── Events ── */
  function toggleSave(id) {
    const e = eventOf(id);
    saved.has(id) ? saved.delete(id) : saved.add(id);
    persist();
    const on = saved.has(id);
    if (e) learn(e, on ? 1 : 0);
    document.querySelectorAll(`[data-save="${CSS.escape(id)}"]`).forEach(b => {
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', `${on ? t().unsave : t().save}: ${b.dataset.name}`);
    });
    updateSavedCount();
    // The recommended list is re-made on the next visit, not under the reader's finger.
    if (!on && state.view === 'guardados') render();
  }
  function setMore(on) { $('.views').classList.toggle('open', on); $('#more').setAttribute('aria-expanded', on); }
  /* Search: the results replace the page while there is something typed. */
  function setFind(on) {
    const nav = $('.views'), q = $('#q');
    nav.classList.toggle('search', on);
    q.tabIndex = on ? 0 : -1;
    if (on) { setMore(false); q.focus({ preventScroll: true }); return; }
    q.value = ''; q.blur(); nav.classList.remove('small'); find();
  }
  function find() {
    state.q = $('#q').value;
    const on = norm(state.q).length > 1, was = state.view === 'cerca';
    if (!on && !was) return;
    if (on && !was) state.from = state.view;
    state.view = on ? 'cerca' : state.from;
    openRow = null; render();
    if (on !== was) goTo(null); else scrollTo({ top: 0, behavior: 'instant' });
  }
  $('#q').addEventListener('input', find);
  $('#find').addEventListener('submit', ev => { ev.preventDefault(); $('#q').blur(); });
  // Keep the bar above the on-screen keyboard.
  if (window.visualViewport) for (const type of ['resize', 'scroll']) visualViewport.addEventListener(type, () => {
    const kb = document.activeElement === $('#q') ? Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) : 0;
    $('.views').style.setProperty('--kb', kb > 80 ? kb + 'px' : '0px');
  });
  $('#q').addEventListener('blur', () => $('.views').style.setProperty('--kb', '0px'));
  const floating = () => getComputedStyle($('.views')).position === 'fixed';

  document.addEventListener('click', ev => {
    const el = ev.target.closest('button,a,.hd'), nav = $('.views');
    if (!ev.target.closest('#more')) setMore(false);
    if (!el) return;
    if (el.classList.contains('skip')) { ev.preventDefault(); $('#titular').tabIndex = -1; $('#titular').focus(); return; }
    if (el.id === 'find-open') { setFind(!nav.classList.contains('search')); return; }
    if (el.id === 'find-close') { setFind(false); return; }
    // A folded bar opens first; leaving the search goes back to where the reader was.
    if (floating() && el.closest('.tabs') && !el.closest('.subs')) {
      if (nav.classList.contains('search')) { setFind(false); return; }
      if (nav.classList.contains('small')) { nav.classList.remove('small'); turn = scrollY; return; }
    }
    if (el.dataset.lang) {
      lang = el.dataset.lang;
      try { localStorage.setItem(LANG_KEY, lang); } catch {}
      render(); return;
    }
    if (el.id === 'more') { setMore(!$('.views').classList.contains('open')); return; }
    if (el.dataset.view) {
      if (nav.classList.contains('search')) setFind(false);
      const again = el.dataset.view === state.view;
      state.view = el.dataset.view;
      const hash = { lista: '', perati: '#recomanat' }[state.view] ?? '#' + state.view;
      history.replaceState(null, '', location.pathname + hash);
      if (!again) { openRow = null; here = null; }
      render(); goTo(null); return;
    }
    if (el.dataset.week) { goWeek(Number(el.dataset.week)); return; }
    if (el.dataset.day) { goTo(secs.find(s => s.dataset.at === el.dataset.day)); return; }
    if (el.dataset.cal) {
      calDay = el.dataset.cal; calPicked = true; openRow = null; render();
      if ($('#cal-day').getBoundingClientRect().top > innerHeight * .6) $('#cal-day').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
      return;
    }
    if (el.dataset.group || el.hasAttribute('data-reset')) {
      state.group = el.dataset.group && el.dataset.group !== state.group ? el.dataset.group : 'todos';
      openRow = null; const deep = scrollY > 0; render();
      // Stay on the same day, or the next one with something on that topic.
      if (state.view !== 'calendari') goTo(deep ? secs.find(s => s.dataset.at === here) : null);
      return;
    }
    if (el.dataset.save) { toggleSave(el.dataset.save); return; }
    if (el.dataset.no) {
      const e = eventOf(el.dataset.no), sec = el.closest('.sec');
      if (e) learn(e, -1);
      sec.classList.add('gone'); setTimeout(() => { const y = scrollY; render(); scrollTo({ top: y, behavior: 'instant' }); }, 260);
      return;
    }
    const r = el.closest('.row[data-row]');
    if (el.hasAttribute('data-went')) { const e = r && eventOf(r.dataset.row); if (e && !taste[e.id]) learn(e, .5); return; }
    if (el.hasAttribute('data-ics')) { const e = r && eventOf(r.dataset.row); if (e) { saveIcs(e); if (!taste[e.id]) learn(e, .5); } return; }
    if (el.tagName === 'A') return;
    if (r && !el.closest('.x') && !String(getSelection())) toggleRow(r);
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && $('.views').classList.contains('search')) { setFind(false); $('#find-open').focus(); return; }
    if (ev.key === 'Escape' && $('.views').classList.contains('open')) { setMore(false); $('#more').focus(); }
  });
  addEventListener('intelect-feed', () => { load(); render(); });

  /* ── Automatic feed: organiser listings checked twice a day by GitHub Actions ── */
  const FEED = RAW + 'intelect-feed/current-events.json';
  const FEED_API = API + 'current-events.json?ref=intelect-feed';
  const FEED_MAX_AGE = 72 * 3600e3, FEED_MAX_BYTES = 2600000;
  // Where a source's events happen when the listing gives no venue or only a room.
  const SOURCE_PLACE = { ateneu: 'ateneu', cccb: 'cccb', 'tertulia-atomica': 'cccb', 'can-carol': 'carol', 'cafes-ub': 'altair',
    crm: 'crm', iccub: 'fisica-ub', filmoteca: 'filmoteca', zumzeig: 'zumzeig', 'mooby-balmes': 'balmes',
    'villa-urania': 'urania', aster: 'aster', 'museu-ciencies': 'museu-ciencies', icrea: 'fcri', itnig: 'itnig' };
  // Research and outreach centres: whatever the title says, these are science.
  const SCIENCE_SOURCES = new Set(['crm', 'iccub', 'icrea', 'ifae-talks', 'ifae-workshops', 'mat-upc', 'aster', 'villa-urania',
    'museu-ciencies', 'cafes-ub', 'scfis', 'upc', 'i2cat', 'tertulia-atomica']);
  const ROOM = /^(sala|auditori|aula|zona|biblioteca|jard[ií]|pati|espai)\b/i;
  let feedChecked = null, showingFeedCache = false;
  const norm = s => String(s ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const isTime = s => typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
  const str = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
  const httpsUrl = s => { try { const u = new URL(s); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const linkKey = s => { try { const u = new URL(s); return u.hostname + u.pathname.replace(/\/$/, ''); } catch { return ''; } };
  function taxonomy(sid, title) {
    const s = norm(sid + ' ' + title);
    if (SCIENCE_SOURCES.has(sid)) return [/seminar|colloqu|col.loqui|workshop|congres|conference|meeting|symposi/.test(s) ? 'congreso' : 'charla', 'Ciencia'];
    if (['filmoteca', 'zumzeig', 'mooby-balmes'].includes(sid)) return [/col.loqui|coloquio|presentacio|acompanyada|q a/.test(s) ? 'cineforo' : 'proyeccion', 'Cine y medios'];
    if (/tertuli|socratic|\bdebat|begudes/.test(s)) return ['dialogo', /\b(ia|ai|ml|llm)\b/.test(s) ? 'IA y datos' : 'Filosofía'];
    if (/\b(ai|ia|llm|python|software|tech|datos|dades|hackathon|tecnologic)\b/.test(s)) return ['charla', 'IA y datos'];
    if (/club de lectura|klub|lectura|llibre|libro|literatur|novel/.test(s)) return [/club|klub/.test(s) ? 'lectura' : 'charla', 'Literatura'];
    if (/cafes ub|cientif|ciencia|recerca|energi|clima|nuclear|fisica|matemat|astro/.test(s)) return ['charla', 'Ciencia y sociedad'];
    if (/actualitat|actualidad|economi|politic|geopol|totalitar/.test(s)) return ['charla', 'Política e historia'];
    if (/filosof|pensament|haraway/.test(s)) return ['charla', 'Filosofía'];
    return ['charla', 'Ideas y cultura'];
  }
  function placeFor(sid, venue) {
    const v = norm(venue);
    // CRM also lists off-campus venues. Its organiser address is not a fallback
    // for explicit sites or rooms, even if a listing mentions the organiser.
    if (sid === 'crm' && v && !v.startsWith('centre de recerca matematica bellaterra')) {
      const key = 'external-crm-' + v;
      places[key] = [/^https?:/.test(venue) ? '' : venue, '', ''];
      return key;
    }
    // A known venue named in the listing, keeping any room the listing adds.
    if (v) {
      for (const [key, p] of Object.entries(places)) {
        const n = norm(Array.isArray(p) ? p[0] : '');
        if (!n || n.length < 4) continue;
        if (n === v) return key;
        const inside = v.startsWith(n + ' ') || (v.length >= 6 && n.length >= 6 && v.includes(n));
        if (inside && Number.isFinite(p[3])) {
          const k = key + '--' + v.replace(/ /g, '-').slice(0, 60);
          if (!places[k]) places[k] = [venue, p[1], p[2], p[3], p[4]];
          return k;
        }
        if (v.length >= 6 && n.length >= 6 && n.includes(v)) return key;
      }
    }
    // No venue, a room name, or a source that only ever uses its own building.
    const home = SOURCE_PLACE[sid];
    if (home && places[home] && (!venue || ROOM.test(venue) || sid !== 'ateneu')) {
      if (!venue) return home;
      const h = places[home], k = home + '--' + v.replace(/ /g, '-').slice(0, 60);
      if (!places[k]) places[k] = [ROOM.test(venue) ? h[0] + ', ' + venue : venue, h[1], h[2], h[3], h[4]];
      return k;
    }
    const key = 'auto-' + (v.replace(/ /g, '-').slice(0, 60) || 'sense-lloc');
    if (!places[key]) places[key] = [/^https?:/.test(venue) ? '' : venue, '', ''];
    return key;
  }
  /* ── Editorial file: researched on the web twice a week by a scheduled agent ── */
  const EDITORIAL = RAW + 'intelect-editorial/editorial-events.json';
  const EDITORIAL_MAX_AGE = 9 * 864e5;
  const KINDS = new Set(Object.keys(T.ca.kinds));
  // A programme URL can describe several occurrences on the same day. Keep
  // separate times, while coalescing the same occurrence across the two feeds.
  function occurrences() {
    const ids = new Set(D.events.map(e => e[0])), urls = new Set(), titles = new Set();
    const key = (date, time, value) => [date, time, value].join('|');
    const add = (id, date, time, url, title, org) => {
      ids.add(id);
      if (url) urls.add(key(date, time, linkKey(url)));
      if (title) titles.add(key(date, time, norm([org, title].join(' '))));
    };
    for (const e of D.events) add(e[0], e[1], e[2] || e[13]?.auto?.doors || '', e[13]?.auto?.sourceUrl || e[12], e[4], e[5]);
    return {
      existing: (date, time, url, title, org) => urls.has(key(date, time, linkKey(url))) || titles.has(key(date, time, norm([org, title].join(' ')))),
      id: (preferred, date, time) => ids.has(preferred) ? preferred + '-' + date + '-' + (time || 'untimed').replace(':', '') : preferred,
      add,
    };
  }
  function mergeEditorial(feed, fromCache) {
    const seen = occurrences();
    for (const e of feed.events) {
      if (!e || !isDay(e.date) || e.date < TODAY) continue;
      const title = str(e.title, 200), org = str(e.organizer, 140), url = httpsUrl(e.url), start = isTime(e.time);
      if (!title || !org || !url || !start) continue;
      if (seen.existing(e.date, start, url, title, org)) continue;
      const id = seen.id('ed-' + norm(str(e.id, 90)).replace(/ /g, '-'), e.date, start);
      const v = e.venue && typeof e.venue === 'object' ? e.venue : {};
      const name = str(v.name, 140);
      let key = name ? placeFor('', name) : '';
      if (!name || key.startsWith('auto-')) {
        key = 'ed-' + (norm(name).replace(/ /g, '-').slice(0, 60) || id);
        const lat = Number(v.lat), lng = Number(v.lng), ok = Number.isFinite(lat) && Number.isFinite(lng) && v.lat !== null;
        places[key] = ok ? [name, str(v.address, 160), str(v.area, 60), lat, lng] : [name, str(v.address, 160), str(v.area, 60)];
      }
      const end = isTime(e.end_time);
      D.events.push([id, e.date, start, end > start ? end : '', title, org, KINDS.has(e.kind) ? e.kind : 'charla',
        str(e.topic, 60), key, str(e.language, 60), str(e.price, 160), str(e.summary, 300), url, fromCache ? { auto: { lastKnown: true } } : {}]);
      seen.add(id, e.date, start, url, title, org);
    }
  }
  function mergeFeed(feed, fromCache) {
    const seen = occurrences();
    for (const e of feed.events) {
      if (!e || !isDay(e.date) || e.date < TODAY || !['current', 'last_known'].includes(e.source_status)) continue;
      const title = str(e.title, 230), org = str(e.organizer, 140), url = httpsUrl(e.url), sid = str(e.source_id, 60);
      if (!title || !org || !url || !sid) continue;
      const doors = e.time_kind === 'doors' ? isTime(e.time) : '';
      const start = doors ? '' : isTime(e.time), end = isTime(e.end_time), slot = start || doors;
      if (seen.existing(e.date, slot, url, title, org)) continue;
      const id = seen.id('feed-' + norm(str(e.id, 120)).replace(/ /g, '-'), e.date, slot);
      const [kind, topic] = taxonomy(sid, title);
      const extra = { auto: { lastKnown: fromCache || e.source_status === 'last_known', doors, sourceUrl: url } };
      const booking = httpsUrl(e.registration_url);
      D.events.push([id, e.date, start, start && end > start ? end : '', title, org, kind, topic, placeFor(sid, str(e.venue, 170)), '', '', '', booking && booking !== url ? booking : url, extra]);
      seen.add(id, e.date, slot, url, title, org);
    }
    if (!fromCache) feedChecked = new Date(feed.checked_at);
  }
  async function getJson(url, headers = {}) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const r = await fetch(url, { headers, signal: ctrl.signal, credentials: 'omit', cache: 'no-store', redirect: 'error' });
      if (!r.ok) throw new Error('fetch');
      const raw = await r.text();
      if (raw.length > FEED_MAX_BYTES) throw new Error('size');
      return JSON.parse(raw);
    } finally { clearTimeout(timer); }
  }
  // Keep the last successfully validated public edition per feed, never the private
  // Site data. Measured from the publisher's verification (not the browser visit):
  // organizer copies expire at 7 days total, editorial at 12 days total.
  const dayMs = 864e5;
  const feeds = [
    { key: 'intelect-public-editorial-v1', urls: [[EDITORIAL]], stamp: 'generated_at', cap: 250,
      fresh: EDITORIAL_MAX_AGE, expires: 12 * dayMs, merge: mergeEditorial },
    { key: 'intelect-public-organizers-v1', urls: [[FEED], [FEED_API, { Accept: 'application/vnd.github.raw+json' }]], stamp: 'checked_at', cap: 1600,
      fresh: FEED_MAX_AGE, expires: 7 * dayMs, merge: mergeFeed },
  ];
  function validFeed(data, spec, maxAge) {
    if (!data || data.schema_version !== 1 || data.timezone !== TZ || !Array.isArray(data.events) || data.events.length > spec.cap) throw new Error('schema');
    const stamp = Date.parse(data[spec.stamp]), age = Date.now() - stamp;
    if (!Number.isFinite(stamp) || age < -300e3 || age > maxAge) throw new Error('stale');
    const active = [];
    for (const e of data.events) {
      if (e && (e.status === 'cancelled' || e.status === 'canceled' || e.source_status === 'cancelled' || e.source_status === 'canceled')) continue;
      if (!e || !isDay(e.date) || !str(e.id, 120) || !str(e.title, 230) || !str(e.organizer, 140) || !httpsUrl(e.url)
        || (spec.stamp === 'generated_at' ? !isTime(e.time) : !str(e.source_id, 60) || !['current', 'last_known'].includes(e.source_status))) throw new Error('row');
      if (e.date >= TODAY) active.push(e);
    }
    return { schema_version: 1, timezone: TZ, [spec.stamp]: data[spec.stamp], events: active };
  }
  const editions = new Map(), memoryCopies = new Map();
  function eligibleCached(data, spec) {
    const verified = validFeed(data, spec, spec.expires);
    const now = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    verified.events = verified.events.filter(e => e.date > TODAY || ((isTime(e.end_time) || isTime(e.time)) > now));
    return verified;
  }
  function readFeedCache(spec) {
    try {
      // The newest verified copy remains available even when storage is disabled.
      if (memoryCopies.has(spec.key)) return eligibleCached(memoryCopies.get(spec.key), spec);
    } catch { memoryCopies.delete(spec.key); }
    try {
      const raw = localStorage.getItem(spec.key);
      if (!raw || raw.length > FEED_MAX_BYTES) return null;
      return eligibleCached(JSON.parse(raw), spec);
    } catch { try { localStorage.removeItem(spec.key); } catch {} return null; }
  }
  async function loadPublicFeed(spec) {
    for (const [url, headers] of spec.urls) {
      try {
        const data = validFeed(await getJson(url, headers), spec, spec.fresh);
        memoryCopies.set(spec.key, data);
        try {
          const raw = JSON.stringify(data);
          if (raw.length <= FEED_MAX_BYTES) localStorage.setItem(spec.key, raw);
          else localStorage.removeItem(spec.key);
        } catch {}
        return { spec, data, fromCache: false };
      } catch {}
    }
    const data = readFeedCache(spec);
    return data?.events.length ? { spec, data, fromCache: true } : null;
  }
  function renderChecked() {
    const el = $('#feed-note');
    if (!el) return;
    el.hidden = !feedChecked && !showingFeedCache;
    const fresh = feedChecked ? t().checked(new Intl.DateTimeFormat(lang === 'ca' ? 'ca-ES' : 'en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: TZ }).format(feedChecked)) : '';
    el.textContent = [fresh, showingFeedCache ? t().cacheNotice : ''].filter(Boolean).join(' ');
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  const hash = location.hash.slice(1);
  if (hash === 'recomanat' || hash === 'perati') state.view = 'perati';
  else if (Object.hasOwn(VIEWS, hash) && hash !== 'cerca') state.view = hash;
  function showEditions() {
    D.events = baseEvents.slice();
    places = { ...basePlaces };
    feedChecked = null;
    showingFeedCache = false;
    const available = [];
    for (const entry of editions.values()) {
      if (!entry) continue;
      const { spec, fromCache } = entry;
      try {
        const data = fromCache ? eligibleCached(entry.data, spec) : validFeed(entry.data, spec, spec.fresh);
        available.push({ spec, data, fromCache });
      } catch {
        const data = readFeedCache(spec);
        if (data?.events.length) available.push({ spec, data, fromCache: true });
      }
    }
    // Fresh entries win over cached duplicates; fresh editorial keeps its richer details.
    for (const entry of available.sort((a, b) => Number(a.fromCache) - Number(b.fromCache))) {
      const before = D.events.length;
      entry.spec.merge(entry.data, entry.fromCache);
      if (entry.fromCache && D.events.length > before) showingFeedCache = true;
    }
    load();
    render();
  }

  let refreshing = null, lastRefresh = -Infinity, rolloverTimer, onlineRetry;
  const REFRESH_COOLDOWN = 60 * 1000;
  function refreshPublic(forced = false) {
    if (refreshing) return refreshing;
    if (!forced && Date.now() - lastRefresh < REFRESH_COOLDOWN) return Promise.resolve();
    lastRefresh = Date.now();
    refreshing = Promise.all([...feeds.map(loadPublicFeed), loadExpos(), loadReco()]).then(results => {
      feeds.forEach((spec, i) => editions.set(spec.key, results[i]));
      ready = true;
      updateCalendarDate();
      showEditions();
    }).finally(() => { refreshing = null; });
    return refreshing;
  }

  function updateCalendarDate() {
    const today = ymd.format(new Date());
    if (today === TODAY) return false;
    TODAY = today;
    state.week = 0;
    return true;
  }
  function armRollover() {
    clearTimeout(rolloverTimer);
    // Find Barcelona's next midnight regardless of DST or the device's timezone.
    const now = Date.now(), today = ymd.format(new Date(now));
    let lo = now, hi = now + 30 * 3600e3;
    while (hi - lo > 1000) {
      const mid = Math.floor((hi + lo) / 2);
      if (ymd.format(new Date(mid)) === today) lo = mid;
      else hi = mid;
    }
    rolloverTimer = setTimeout(() => {
      if (!document.hidden) resumePublic();
    }, hi - now + 200);
  }
  function resumePublic() {
    const rolled = updateCalendarDate();
    if (rolled) showEditions();
    armRollover();
    refreshPublic(rolled);
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) resumePublic(); });
  addEventListener('pageshow', () => { if (!document.hidden) resumePublic(); });
  addEventListener('online', () => {
    if (document.hidden) return;
    resumePublic();
    // A reconnect just after a failed fetch still gets one recovery attempt.
    if (!showingFeedCache && feeds.every(spec => editions.get(spec.key)?.fromCache === false)) return;
    clearTimeout(onlineRetry);
    onlineRetry = setTimeout(() => { if (!document.hidden) resumePublic(); }, REFRESH_COOLDOWN);
  });
  load();
  render();
  armRollover();
  refreshPublic();
})();
