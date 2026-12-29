/* Vivere et Cogitare BCN, programa setmanal (v25) */
(() => {
  'use strict';
  const baseEvents = Array.isArray(window.INTELECT?.events) ? window.INTELECT.events.slice() : [];
  const basePlaces = { ...(window.INTELECT_PLACES || {}), ...(window.INTELECT?.places || {}) };
  const D = { events: baseEvents.slice() };
  let places = { ...basePlaces };
  const SAVE_KEY = 'intelect-saved-v10';
  const LANG_KEY = 'intelect-lang';
  const RANGE_KEY = 'intelect-programme-days';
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
      skip: 'Salta al programa', views: 'Vistes', more: 'Altres seccions', filters: 'Filtres',
      navList: 'Programa', navMap: 'Mapa', navSaved: 'Desats', navExpo: 'Exposicions', navForYou: 'Per a tu',
      navCal: 'Calendari', navScience: 'Ciència', navGroups: 'Grups',
      recoTop: 'No t’ho perdis', recoMore: 'També per a tu', recoCount: n => `${n} ${n === 1 ? 'recomanació' : 'recomanacions'}`,
      recoSessions: n => `i ${n} ${n === 1 ? 'sessió' : 'sessions'} més`, recoEmpty: 'Encara no hi ha recomanacions. Mira el programa complet.',
      recoNote: 'Triat automàticament cada dia segons el teu perfil: IA, matemàtiques, física, tecnologia, negoci, geopolítica i filosofia, amb prioritat per als centres de recerca i l’escena jove local.',
      recoSeeAll: 'Tot el programa',
      expoClosing: 'Tanquen aviat', expoOpen: 'Obertes ara', expoSoon: 'Properament',
      expoUntil: (d, m) => `Fins al ${d} ${T.ca.monthOf(m)}`, expoFrom: (d, m) => `Des del ${d} ${T.ca.monthOf(m)}`,
      expoOpens: 'Inaugura', expoLast: 'Últim dia', expoCount: n => `${n} ${n === 1 ? 'exposició' : 'exposicions'}`,
      expoEmpty: 'No s’ha pogut carregar la llista d’exposicions.', expoNote: 'Exposicions dels principals museus i centres d’art, segons l’Agenda Cultural de la Generalitat.',
      calNote: 'Els dies marcats tenen activitats. El punt vermell vol dir que n’hi ha alguna triada per a tu. Toca un dia per veure’l.',
      calPick: 'Triat per a tu', calNone: 'Aquest dia no hi ha cap activitat.', calLegend: 'activitats',
      sciKicker: 'Física, matemàtiques, astronomia i IA', sciUpcoming: 'Pròximes activitats', sciPlaces: 'On seguir la ciència',
      sciNote: 'Activitats de centres de recerca i divulgació dels pròxims tres mesos. Les fonts es revisen cada dia.',
      grpHead: 'Escena local', grpNote: 'Grups i cercles de l’escena local que val la pena seguir. Quan tenen una activitat anunciada, surt aquí.',
      nextOne: 'Pròxima activitat', noNext: 'Sense data anunciada', follow: 'Agenda', sessions: n => `i ${n} ${n === 1 ? 'sessió' : 'sessions'} més`,
      prevWeek: 'Setmana anterior', nextWeek: 'Setmana següent',
      lede: 'Conferències, debats i ciència a Barcelona, amb gent que en sap. Consulta l’accés i la inscripció de cada activitat.',
      footer: "Comprova sempre l’horari, l’aforament i la inscripció a la web de l’organitzador.",
      days: ['dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.', 'dg.'],
      daysLong: ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'],
      months: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
      monthOf: m => (/^[aeiou]/.test(m) ? 'd’' : 'de ') + m,
      range: (a, b, ma, mb, ya, yb) => ya !== yb ? `Del ${a} ${T.ca.monthOf(ma)} de ${ya} al ${b} ${T.ca.monthOf(mb)} de ${yb}` : ma === mb ? `Del ${a} al ${b} ${T.ca.monthOf(mb)} de ${yb}` : `Del ${a} ${T.ca.monthOf(ma)} al ${b} ${T.ca.monthOf(mb)} de ${yb}`,
      count: n => `${n} ${n === 1 ? 'activitat' : 'activitats'}`,
      h1: { lista: ['Aquesta setmana', 'a <span class="red">Barcelona</span>'], mapa: ['Aquest mes', 'a <span class="red">Barcelona</span>'], guardados: ['Els teus', '<span class="red">plans</span>'], expos: ['Exposicions', 'a <span class="red">Barcelona</span>'], perati: ['Triat', 'per a <span class="red">tu</span>'], calendari: ['Tres mesos', 'a <span class="red">Barcelona</span>'], ciencia: ['Ciència', 'a <span class="red">Barcelona</span>'], grups: ['Grups', 'per <span class="red">seguir</span>'] },
      fromToday: 'Set dies', rangeLabel: 'Abast del programa', weekChoice: '7 dies', monthChoice: '30 dies',
      checked: d => `Fonts revisades automàticament el ${d}.`, lastKnown: 'Última dada confirmada. Comprova l’anunci original.', cacheNotice: 'No s’ha pogut actualitzar tota l’agenda. Algunes activitats provenen de l’última còpia verificada.', doors: h => `Obertura de portes a les ${h}.`, all: 'Tot', today: 'Avui', todayShort: 'avui',
      groups: { todos: 'Tot', ideas: 'Idees i política', ciencia: 'Ciència', tech: 'Tecnologia', cultura: 'Llibres, cinema i art' },
      until: t => `fins a les ${t}`, tbc: 'Hora per confirmar',
      dayHead: (d, m) => `${d} ${m}`,
      empty: 'No hi ha activitats amb aquests filtres.', reset: 'Mostra-ho tot',
      emptySaved: 'Encara no has desat cap activitat.', emptyMap: 'No hi ha activitats al mapa.',
      noMap: 'El mapa no està disponible.',
      save: 'Desa', saved: 'Desat', unsave: 'Treu de desats', close: 'Tanca',
      when: (wd, d, m, s, e) => `${cap(wd)} ${d} ${T.ca.monthOf(m)}${s ? (e ? `, de ${s} a ${e}` : `, a les ${s}`) : ''}`,
      place: 'Lloc', format: 'Format', language: 'Idioma', price: 'Entrada', note: 'Nota',
      web: 'Web de l’organitzador', route: 'Com arribar-hi',
      kinds: { lectura: 'Club de lectura', cineforo: 'Cinefòrum', dialogo: 'Debat', laboratorio: 'Laboratori', charla: 'Xerrada', proyeccion: 'Projecció', taller: 'Taller', congreso: 'Congrés' },
      topics: { 'Literatura': 'Literatura', 'Política e historia': 'Política i història', 'Filosofía': 'Filosofia', 'Cine y medios': 'Cinema i mitjans', 'IA y datos': 'IA i dades', 'Ingeniería': 'Enginyeria', 'Empresa y producto': 'Empresa i producte', 'Ciencia': 'Ciència', 'Ciudad y arquitectura': 'Ciutat i arquitectura', 'Arte y fotografía': 'Art i fotografia', 'Economía': 'Economia', 'Ciencia y sociedad': 'Ciència i societat', 'Arte y sociedad': 'Art i societat', 'Economía e historia': 'Economia i història', 'Música y sonido': 'Música i so', 'Política y economía': 'Política i economia', 'Ideas y cultura': 'Idees i cultura' },
      langs: [[/castellano/gi, 'castellà'], [/catal[aá]n/gi, 'català'], [/ingl[eé]s/gi, 'anglès'], [/subt[ií]tulos en/gi, 'subtítols en'], [/franc[eé]s/gi, 'francès']],
      title: 'Vivere et Cogitare BCN, programa de la setmana',
    },
    en: {
      skip: 'Skip to programme', views: 'Views', more: 'Other sections', filters: 'Filters',
      navList: 'Programme', navMap: 'Map', navSaved: 'Saved', navExpo: 'Exhibitions', navForYou: 'For you',
      navCal: 'Calendar', navScience: 'Science', navGroups: 'Groups',
      recoTop: 'Don’t miss', recoMore: 'Also for you', recoCount: n => `${n} ${n === 1 ? 'pick' : 'picks'}`,
      recoSessions: n => `and ${n} more ${n === 1 ? 'session' : 'sessions'}`, recoEmpty: 'No recommendations yet. See the full programme.',
      recoNote: 'Picked automatically every day from your profile: AI, maths, physics, technology, business, geopolitics and philosophy, with priority for research centres and the local young scene.',
      recoSeeAll: 'Full programme',
      expoClosing: 'Closing soon', expoOpen: 'On now', expoSoon: 'Opening soon',
      expoUntil: (d, m) => `Until ${m} ${d}`, expoFrom: (d, m) => `From ${m} ${d}`,
      expoOpens: 'Opens', expoLast: 'Last day', expoCount: n => `${n} ${n === 1 ? 'exhibition' : 'exhibitions'}`,
      expoEmpty: 'The exhibitions list could not be loaded.', expoNote: 'Exhibitions at the main museums and art centres, from the Generalitat’s cultural agenda.',
      calNote: 'Marked days have events. A red dot means one of them was picked for you. Tap a day to see it.',
      calPick: 'Picked for you', calNone: 'Nothing on this day.', calLegend: 'events',
      sciKicker: 'Physics, maths, astronomy and AI', sciUpcoming: 'Coming up', sciPlaces: 'Where to follow science',
      sciNote: 'Events at research and outreach centres over the next three months. Sources are checked every day.',
      grpHead: 'Local scene', grpNote: 'Groups and circles from the local scene worth following. When one has an event announced, it shows here.',
      nextOne: 'Next event', noNext: 'No date announced', follow: 'Agenda', sessions: n => `and ${n} more ${n === 1 ? 'session' : 'sessions'}`,
      prevWeek: 'Previous week', nextWeek: 'Next week',
      lede: 'Lectures, debates and science in Barcelona, with people who know their subject. Check access and registration for each event.',
      footer: 'Always check times, capacity and registration on the organiser’s website.',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      daysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      range: (a, b, ma, mb, ya, yb) => ya !== yb ? `${ma} ${a}, ${ya} to ${mb} ${b}, ${yb}` : ma === mb ? `${mb} ${a} to ${b}, ${yb}` : `${ma} ${a} to ${mb} ${b}, ${yb}`,
      count: n => `${n} ${n === 1 ? 'event' : 'events'}`,
      h1: { lista: ['This week', 'in <span class="red">Barcelona</span>'], mapa: ['This month', 'in <span class="red">Barcelona</span>'], guardados: ['Your', '<span class="red">plans</span>'], expos: ['Exhibitions', 'in <span class="red">Barcelona</span>'], perati: ['Picked', 'for <span class="red">you</span>'], calendari: ['Three months', 'in <span class="red">Barcelona</span>'], ciencia: ['Science', 'in <span class="red">Barcelona</span>'], grups: ['Groups', 'to <span class="red">follow</span>'] },
      fromToday: 'Seven days', rangeLabel: 'Programme date range', weekChoice: '7 days', monthChoice: '30 days',
      checked: d => `Sources checked automatically on ${d}.`, lastKnown: 'Last confirmed listing. Check the original announcement.', cacheNotice: 'The full programme could not be refreshed. Some listings are from the last verified copy.', doors: h => `Doors open at ${h}.`, all: 'All', today: 'Today', todayShort: 'today',
      groups: { todos: 'All', ideas: 'Ideas and politics', ciencia: 'Science', tech: 'Technology', cultura: 'Books, film and art' },
      until: t => `until ${t}`, tbc: 'Time to be confirmed',
      dayHead: (d, m) => `${m} ${d}`,
      empty: 'No events match these filters.', reset: 'Show everything',
      emptySaved: 'You haven’t saved anything yet.', emptyMap: 'No events on the map.',
      noMap: 'The map is not available.',
      save: 'Save', saved: 'Saved', unsave: 'Remove from saved', close: 'Close',
      when: (wd, d, m, s, e) => `${wd}, ${m} ${d}${s ? (e ? `, ${s} to ${e}` : ` at ${s}`) : ''}`,
      place: 'Venue', format: 'Format', language: 'Language', price: 'Admission', note: 'Note',
      web: 'Organiser’s website', route: 'Directions',
      kinds: { lectura: 'Book club', cineforo: 'Film forum', dialogo: 'Debate', laboratorio: 'Lab', charla: 'Talk', proyeccion: 'Screening', taller: 'Workshop', congreso: 'Conference' },
      topics: { 'Literatura': 'Literature', 'Política e historia': 'Politics and history', 'Filosofía': 'Philosophy', 'Cine y medios': 'Film and media', 'IA y datos': 'AI and data', 'Ingeniería': 'Engineering', 'Empresa y producto': 'Business and product', 'Ciencia': 'Science', 'Ciudad y arquitectura': 'City and architecture', 'Arte y fotografía': 'Art and photography', 'Economía': 'Economics', 'Ciencia y sociedad': 'Science and society', 'Arte y sociedad': 'Art and society', 'Economía e historia': 'Economics and history', 'Música y sonido': 'Music and sound', 'Política y economía': 'Politics and economics', 'Ideas y cultura': 'Ideas and culture' },
      langs: [[/castellano/gi, 'Spanish'], [/catal[aá]n/gi, 'Catalan'], [/ingl[eé]s/gi, 'English'], [/subt[ií]tulos en/gi, 'subtitles in'], [/franc[eé]s/gi, 'French']],
      title: 'Vivere et Cogitare BCN, this week’s programme',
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

  const WEEK_DAYS = 7, MONTH_DAYS = 30;
  let programmeDays = WEEK_DAYS;
  try { if (localStorage.getItem(RANGE_KEY) === String(MONTH_DAYS)) programmeDays = MONTH_DAYS; } catch {}
  const state = { view: 'perati', day: 'all', group: 'todos', programmeDays };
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
  const listDays = () => [...Array(WEEK_DAYS)].map((_, i) => addDays(TODAY, i));
  const lastList = () => addDays(TODAY, state.programmeDays - 1);
  const lastMap = () => addDays(TODAY, MONTH_DAYS - 1);
  const byGroup = e => state.group === 'todos' || groupOf(e.topic, e.title) === state.group;
  const visible = () => ALL.filter(e => e.date <= lastList())
    .filter(e => state.day === 'all' || e.date === state.day)
    .filter(byGroup);
  const mapVisible = () => ALL.filter(e => e.date <= lastMap()).filter(byGroup);

  /* ── Static texts ── */
  function applyStatic() {
    document.documentElement.lang = lang;
    document.title = t().title;
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t()[el.dataset.t]; });
    document.querySelectorAll('[data-t-label]').forEach(el => el.setAttribute('aria-label', t()[el.dataset.tLabel]));
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  }

  /* ── Masthead ── */
  function renderMast() {
    const last = state.view === 'mapa' ? lastMap() : ['calendari', 'ciencia', 'grups'].includes(state.view) ? lastCal() : lastList();
    const n = state.view === 'guardados' ? ALL.filter(e => saved.has(e.id)).length
      : state.view === 'ciencia' ? sciEvents().length : ALL.filter(e => e.date <= last).length;
    $('#week-range').textContent = ['guardados', 'expos', 'perati', 'grups'].includes(state.view) ? '' : t().range(dayNum(TODAY), dayNum(last), month(TODAY), month(last), year(TODAY), year(last));
    $('#week-total').textContent = state.view === 'expos' ? t().expoCount(EXPOS.length) : state.view === 'perati' ? t().recoCount(RECO.length)
      : state.view === 'grups' ? '' : t().count(n);
    const headline = state.view === 'lista' && state.programmeDays === MONTH_DAYS ? 'mapa' : state.view;
    $('#titular').innerHTML = t().h1[headline].map(l => `<span>${l}</span>`).join('');
  }

  /* ── Programme range, day strip and topics ── */
  const rangeControls = document.createElement('div');
  rangeControls.className = 'topics';
  rangeControls.setAttribute('role', 'group');
  // Reuse the app's existing filter-button appearance without changing the map controls.
  rangeControls.style.marginBottom = '10px';
  rangeControls.innerHTML = `<button type="button" data-programme-days="${WEEK_DAYS}"></button><button type="button" data-programme-days="${MONTH_DAYS}"></button>`;
  rangeControls.querySelectorAll('button').forEach(button => { button.style.minHeight = '44px'; });
  $('.week-nav').prepend(rangeControls);
  function renderControls() {
    rangeControls.setAttribute('aria-label', t().rangeLabel);
    rangeControls.querySelectorAll('button').forEach(button => {
      button.textContent = Number(button.dataset.programmeDays) === WEEK_DAYS ? t().weekChoice : t().monthChoice;
      button.setAttribute('aria-pressed', Number(button.dataset.programmeDays) === state.programmeDays);
    });
    const inWeek = ALL.filter(e => e.date <= addDays(TODAY, WEEK_DAYS - 1)).filter(byGroup);
    let html = `<button type="button" class="day all" data-day="all" aria-pressed="${state.day === 'all'}"><small>${t().fromToday}</small><strong>${t().all}</strong><span>${inWeek.length}</span></button>`;
    html += listDays().map(d => {
      const n = inWeek.filter(e => e.date === d).length;
      const label = d === TODAY ? t().todayShort : t().days[wdIndex(d)];
      return `<button type="button" class="day" data-day="${d}" aria-pressed="${state.day === d}" ${n ? '' : 'disabled'} aria-label="${t().daysLong[wdIndex(d)]} ${dayNum(d)}, ${t().count(n)}"><small>${cap(label)}</small><strong>${dayNum(d)}</strong><span>${n}</span></button>`;
    }).join('');
    $('#days').hidden = state.programmeDays !== WEEK_DAYS;
    $('#days').innerHTML = html;
    $('#days').setAttribute('aria-label', t().filters);
    $('.week-nav').hidden = state.view === 'mapa' || state.view === 'calendari';
    $('#topics').innerHTML = GROUP_KEYS.map(k => `<button type="button" data-group="${k}" aria-pressed="${state.group === k}">${t().groups[k]}</button>`).join('');
  }

  /* ── Rows ── */
  const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h12v17l-6-4-6 4z"/></svg>';
  function row(e) {
    const p = placeOf(e.place);
    const where = clean([p.name, p.area].filter(Boolean).join(', '));
    const what = [kindLabel(e.kind), topicLabel(e.topic)].filter(Boolean).join(', ');
    const on = saved.has(e.id);
    return `<li class="row" data-id="${esc(e.id)}">
      <time datetime="${e.date}T${e.start || '00:00'}">${e.start || `<small>${t().tbc}</small>`}${e.start && e.end ? `<small>${t().until(e.end)}</small>` : ''}</time>
      <div class="body">
        <button type="button" class="title" data-open="${esc(e.id)}">${esc(clean(e.title))}</button>
        ${where ? `<p class="where">${esc(where)}</p>` : ''}
        ${e.org ? `<p class="who">${esc(clean(e.org))}</p>` : ''}
        ${e.more?.length ? `<p class="more-times">${esc(t().sessions(e.more.length))}${e.more.some(Boolean) ? ': ' + esc(e.more.filter(Boolean).join(', ')) : ''}</p>` : ''}
        ${what ? `<p class="what">${esc(what)}</p>` : ''}
      </div>
      <button type="button" class="save" data-save="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? t().unsave : t().save}: ${esc(e.title)}">${BOOK}</button>
    </li>`;
  }
  const dayTitle = d => d === TODAY ? t().today : t().daysLong[wdIndex(d)];
  function grouped(list) {
    const by = new Map();
    list.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    return [...by].map(([d, l]) => `<section class="daygroup" aria-label="${t().daysLong[wdIndex(d)]} ${dayNum(d)}">
      <header><h2>${dayTitle(d)}<span>${t().dayHead(dayNum(d), month(d))}</span></h2><p>${t().count(l.length)}</p>${expoMarks(d)}</header>
      <ul class="rows">${l.map(row).join('')}</ul>
    </section>`).join('');
  }
  /* ── Exhibitions ── */
  // On the programme, a day shows the exhibitions that open or close on it.
  function expoMarks(d) {
    if (state.view === 'guardados') return '';
    const marks = EXPOS.filter(x => (x.start === d && x.start >= TODAY) || x.end === d).slice(0, 4);
    return marks.length ? `<ul class="expo-marks">${marks.map(x => `<li><b>${x.end === d ? t().expoLast : t().expoOpens}</b> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><span>${esc(x.venue)}</span></li>`).join('')}</ul>` : '';
  }
  function expoRow(x, label) {
    return `<li class="row expo-row"><time datetime="${x.end}"><small>${esc(label)}</small></time>
      <div class="body"><a class="title" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><p class="where">${esc(x.venue)}</p></div><span></span></li>`;
  }
  function renderExpos() {
    const el = $('#expos');
    if (!EXPOS.length) { el.innerHTML = `<div class="empty"><p>${t().expoEmpty}</p></div>`; return; }
    const soonEnd = addDays(TODAY, 14);
    const open = EXPOS.filter(x => x.start <= TODAY);
    const blocks = [
      [t().expoClosing, open.filter(x => x.end <= soonEnd), x => t().expoUntil(dayNum(x.end), month(x.end))],
      [t().expoOpen, open.filter(x => x.end > soonEnd), x => t().expoUntil(dayNum(x.end), month(x.end))],
      [t().expoSoon, EXPOS.filter(x => x.start > TODAY).sort((a, b) => a.start.localeCompare(b.start)), x => t().expoFrom(dayNum(x.start), month(x.start))],
    ].filter(([, list]) => list.length);
    el.innerHTML = blocks.map(([head, list, when]) => `<section class="daygroup">
      <header><h2>${esc(head)}</h2><p>${t().expoCount(list.length)}</p></header>
      <ul class="rows">${list.map(x => expoRow(x, when(x))).join('')}</ul></section>`).join('')
      + `<p class="expo-note">${t().expoNote}</p>`;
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
  function recoItem(p, big) {
    const e = recoEvent(p), on = e && saved.has(e.id);
    const title = e ? `<button type="button" class="title" data-open="${esc(e.id)}">${esc(clean(p.title))}</button>`
      : `<a class="title" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(clean(p.title))}</a>`;
    const when = p.date === TODAY ? (p.time ? `${t().today} · ${p.time}` : t().today)
      : t().when(t().daysLong[wdIndex(p.date)], dayNum(p.date), month(p.date), p.time || '', '');
    const why = p.reasons.map(r => `<li>${esc(r[lang] || r.ca)}</li>`).join('');
    return `<li class="row reco${big ? ' reco-top' : ''}"${e ? ` data-id="${esc(e.id)}"` : ''}>
      <time class="reco-day" datetime="${p.date}T${p.time || '00:00'}">${dayNum(p.date)}<small>${t().days[wdIndex(p.date)]} ${month(p.date).slice(0, 3)}</small></time>
      <div class="body">
        <p class="reco-when">${esc(when)}</p>
        ${title}
        ${p.venue ? `<p class="where">${esc(clean(p.venue))}</p>` : ''}
        ${p.summary ? `<p class="reco-sum">${esc(p.summary)}</p>` : ''}
        <p class="who">${esc(clean(p.organizer))}${p.sessions > 1 ? ` <span class="reco-more">${t().recoSessions(p.sessions - 1)}</span>` : ''}</p>
        ${why ? `<ul class="reco-why">${why}</ul>` : ''}
      </div>
      ${e ? `<button type="button" class="save" data-save="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? t().unsave : t().save}: ${esc(p.title)}">${BOOK}</button>` : '<span></span>'}
    </li>`;
  }
  function renderReco() {
    const el = $('#perati');
    const list = RECO.filter(p => p.date >= TODAY);
    if (!list.length) { el.innerHTML = `<div class="empty"><p>${t().recoEmpty}</p><button type="button" data-view="lista">${t().recoSeeAll}</button></div>`; return; }
    const top = list.filter(p => p.highlight), rest = list.filter(p => !p.highlight);
    el.innerHTML = [[t().recoTop, top, true], [t().recoMore, rest, false]].filter(([, l]) => l.length)
      .map(([head, l, big]) => `<section class="daygroup">
        <header><h2>${esc(head)}</h2><p>${t().recoCount(l.length)}</p></header>
        <ul class="rows">${l.map(p => recoItem(p, big)).join('')}</ul></section>`).join('')
      + `<p class="expo-note">${t().recoNote} <button type="button" class="reco-all" data-view="lista">${t().recoSeeAll} →</button></p>`;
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
    const el = $('#programa');
    if (state.view === 'guardados') {
      const list = ALL.filter(e => saved.has(e.id));
      el.innerHTML = list.length ? grouped(list) : `<div class="empty"><p>${t().emptySaved}</p></div>`;
      return;
    }
    const list = visible();
    el.innerHTML = list.length ? grouped(list)
      : `<div class="empty"><p>${t().empty}</p>${state.group !== 'todos' || state.day !== 'all' ? `<button type="button" data-reset>${t().reset}</button>` : ''}</div>`;
  }

  /* ── Calendar: three months ahead, a day's events below the grid ── */
  const CAL_DAYS = 92;
  const lastCal = () => addDays(TODAY, CAL_DAYS - 1);
  let calDay = null, calPicked = false;
  const calVisible = () => ALL.filter(e => e.date <= lastCal()).filter(byGroup);
  const pickDays = () => new Set(RECO.map(p => p.date));
  function renderCal() {
    const el = $('#calendari');
    const list = calVisible(), by = new Map(), picks = pickDays();
    list.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    // Until the reader picks a day, show the first day that has something on.
    if (!calPicked || !calDay || calDay < TODAY || calDay > lastCal()) calDay = [...by.keys()][0] || TODAY;
    const months = [];
    for (let m = TODAY.slice(0, 7); m <= lastCal().slice(0, 7);) {
      months.push(m);
      const d = toDate(m + '-01'); d.setUTCMonth(d.getUTCMonth() + 1); m = iso(d).slice(0, 7);
    }
    const head = t().days.map(d => `<span aria-hidden="true">${esc(cap(d).replace('.', ''))}</span>`).join('');
    const grid = months.map(m => {
      const first = m + '-01', end = toDate(first); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
      // In the current month, start at this week's Monday: past weeks are noise.
      const from = m === TODAY.slice(0, 7) && mondayOf(TODAY) > first ? dayNum(mondayOf(TODAY)) : 1;
      const cells = [...Array(from === 1 ? wdIndex(first) : 0)].map(() => '<span></span>');
      for (let i = from; i <= end.getUTCDate(); i++) {
        const d = m + '-' + String(i).padStart(2, '0'), n = (by.get(d) || []).length;
        const out = d < TODAY || d > lastCal(), expo = EXPOS.some(x => (x.start === d && d >= TODAY) || x.end === d);
        const label = `${t().daysLong[wdIndex(d)]} ${i}, ${t().count(n)}${picks.has(d) ? ', ' + t().calPick : ''}`;
        cells.push(`<button type="button" class="cal-day${n ? ' has' : ''}${d === TODAY ? ' today' : ''}" data-cal="${d}" aria-pressed="${d === calDay}" aria-label="${esc(label)}" ${out ? 'disabled' : ''}>
          <b>${i}</b>${n ? `<span class="cal-n">${n}</span>` : ''}${picks.has(d) ? '<i class="cal-pick" aria-hidden="true"></i>' : ''}${expo ? '<i class="cal-expo" aria-hidden="true"></i>' : ''}</button>`);
      }
      return `<section class="cal-month" aria-label="${esc(cap(month(first)))} ${year(first)}">
        <h2>${esc(cap(month(first)))} <span>${year(first)}</span></h2>
        <div class="cal-grid">${head}${cells.join('')}</div></section>`;
    }).join('');
    const day = by.get(calDay) || [];
    el.innerHTML = `<div class="cal-months">${grid}</div><p class="expo-note cal-note">${t().calNote}</p>
      <div class="cal-detail">${day.length ? grouped(day) : `<section class="daygroup"><header><h2>${dayTitle(calDay)}<span>${t().dayHead(dayNum(calDay), month(calDay))}</span></h2></header><p class="cal-none">${t().calNone}</p>${expoMarks(calDay)}</section>`}</div>`;
  }

  /* ── Science and Groups: live events plus a curated directory ── */
  const nextFor = (re, list) => list.find(e => re.test(norm(e.org + ' ' + placeOf(e.place).name)));
  function dirRow(item, list) {
    const e = nextFor(item.match, list);
    const when = e ? `${dayNum(e.date)} ${month(e.date).slice(0, 3)}.` : '';
    return `<li class="row dir-row"${e ? ` data-id="${esc(e.id)}"` : ''}>
      <time${e ? ` datetime="${e.date}"` : ''}>${e ? esc(when) : '<small>—</small>'}</time>
      <div class="body">
        <a class="title" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.name)}</a>
        <p class="who">${esc(item[lang] || item.ca)}</p>
        ${e ? `<p class="dir-next"><b>${t().nextOne}</b> <button type="button" data-open="${esc(e.id)}">${esc(clean(e.title))}</button></p>` : `<p class="dir-next none">${t().noNext}</p>`}
      </div><span></span></li>`;
  }
  const sciEvents = () => ALL.filter(e => e.date <= lastCal() && groupOf(e.topic, e.title) === 'ciencia');
  function renderScience() {
    const list = sciEvents();
    $('#ciencia').innerHTML = `<p class="section-kicker">${t().sciKicker}</p>
      ${list.length ? grouped(list) : `<div class="empty"><p>${t().empty}</p></div>`}
      <p class="expo-note">${t().sciNote}</p>
      <section class="daygroup dir"><header><h2>${t().sciPlaces}</h2></header>
        <ul class="rows">${SCIENCE_PLACES.map(x => dirRow(x, list)).join('')}</ul></section>`;
  }
  function renderGroups() {
    const list = ALL.filter(e => e.date <= lastCal());
    $('#grups').innerHTML = `<section class="daygroup dir"><header><h2>${t().grpHead}</h2><p>${t().grpNote}</p></header>
      <ul class="rows">${GROUPS.map(x => dirRow(x, list)).join('')}</ul></section>`;
  }

  /* ── Map ── */
  let map, layer;
  function renderMap() {
    if (!window.L) { $('#map-list').innerHTML = `<p class="who">${t().noMap}</p>`; return; }
    if (!map) {
      map = L.map('map', { scrollWheelZoom: false }).setView([41.3925, 2.165], 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      layer = L.layerGroup().addTo(map);
    }
    layer.clearLayers();
    const list = mapVisible();
    const at = new Map();
    list.forEach(e => {
      const p = placeOf(e.place);
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
      const k = p.lat + ',' + p.lng;
      if (!at.has(k)) at.set(k, { p, items: [] });
      at.get(k).items.push(e);
    });
    const pts = [];
    at.forEach(({ p, items }) => {
      const icon = L.divIcon({ className: '', html: `<div class="pin">${items.length}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] });
      L.marker([p.lat, p.lng], { icon, title: p.name }).addTo(layer).on('click', () => focusPlace(items.map(i => i.id)));
      pts.push([p.lat, p.lng]);
    });
    if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 15 });
    setTimeout(() => map.invalidateSize(), 0);
    const by = new Map();
    list.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    $('#map-list').innerHTML = list.length
      ? [...by].map(([d, l]) => `<h3>${dayTitle(d)} ${dayNum(d)}</h3><ul class="rows">${l.map(row).join('')}</ul>`).join('')
      : `<div class="empty"><p>${t().emptyMap}</p></div>`;
  }
  function focusPlace(ids) {
    document.querySelectorAll('.map-list .row').forEach(r => r.classList.toggle('active', ids.includes(r.dataset.id)));
    document.querySelector(`.map-list .row[data-id="${CSS.escape(ids[0])}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ── Detail ── */
  let openId = null;
  function openFicha(id) {
    const e = ALL.find(x => x.id === id); if (!e) return;
    openId = id;
    const p = placeOf(e.place);
    const when = t().when(t().daysLong[wdIndex(e.date)], dayNum(e.date), month(e.date), e.start, e.end);
    const maps = p.addr || p.name ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([p.name, p.addr, 'Barcelona'].filter(Boolean).join(', ')) : '';
    const extra = Object.entries(e.extra || {}).filter(([k, v]) => typeof v === 'string' && v && !/label|status/i.test(k)).slice(0, 2).map(([, v]) => clean(v));
    const auto = e.extra && e.extra.auto;
    if (auto && auto.doors) extra.unshift(t().doors(auto.doors));
    if (auto && auto.lastKnown) extra.push(t().lastKnown);
    const format = [kindLabel(e.kind), topicLabel(e.topic)].filter(Boolean).join(', ');
    const on = saved.has(e.id);
    $('#ficha-body').innerHTML = `
      <div class="ficha-top"><p class="ficha-when">${esc(when)}</p><button type="button" class="close" data-close aria-label="${t().close}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <h2 id="ficha-title">${esc(clean(e.title))}</h2>
      ${e.org ? `<p class="ficha-org">${esc(clean(e.org))}</p>` : ''}
      ${e.desc ? `<p class="ficha-desc">${esc(clean(e.desc))}</p>` : ''}
      <dl class="ficha-facts">
        ${p.name ? `<dt>${t().place}</dt><dd>${esc(clean(p.name))}${p.addr ? '<br>' + esc(clean(p.addr)) : ''}${p.area ? ', ' + esc(p.area) : ''}</dd>` : ''}
        ${format ? `<dt>${t().format}</dt><dd>${esc(format)}</dd>` : ''}
        ${e.lang ? `<dt>${t().language}</dt><dd>${esc(langText(e.lang))}</dd>` : ''}
        ${e.price ? `<dt>${t().price}</dt><dd>${esc(clean(e.price))}</dd>` : ''}
        ${extra.map(v => `<dt>${t().note}</dt><dd>${esc(v)}</dd>`).join('')}
      </dl>
      <div class="ficha-actions">
        ${e.url ? `<a class="btn primary" href="${esc(e.url)}" target="_blank" rel="noopener">${t().web}</a>` : ''}
        <button type="button" class="btn" data-save="${esc(e.id)}" aria-pressed="${on}">${on ? t().saved : t().save}</button>
        ${maps ? `<a class="btn" href="${maps}" target="_blank" rel="noopener">${t().route}</a>` : ''}
      </div>`;
    if (!$('#ficha').open) $('#ficha').showModal();
  }

  /* ── Render ── */
  function updateSavedCount() {
    const n = ALL.filter(e => saved.has(e.id)).length;
    const c = $('#saved-count'); c.textContent = n; c.hidden = !n;
  }
  function stickyOffset() {
    const top = $('.top').offsetHeight, ctr = $('.controls');
    const root = document.documentElement.style;
    root.setProperty('--top-h', top + 'px');
    root.setProperty('--stick', (top + (ctr.hidden ? 0 : ctr.offsetHeight) + 18) + 'px');
  }
  function render() {
    applyStatic();
    renderMast();
    renderControls();
    const v = state.view;
    const own = { mapa: renderMap, expos: renderExpos, perati: renderReco, calendari: renderCal, ciencia: renderScience, grups: renderGroups };
    $('.controls').hidden = !['lista', 'mapa', 'calendari'].includes(v);
    $('#programa').hidden = !!own[v];
    ['mapa', 'expos', 'perati', 'calendari', 'ciencia', 'grups'].forEach(id => { $('#' + id).hidden = id !== v; });
    document.querySelectorAll('.views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
    (own[v] || renderList)();
    updateSavedCount();
    renderChecked();
    stickyOffset();
    if ($('#ficha').open && openId) openFicha(openId);
  }

  /* ── Events ── */
  document.addEventListener('click', ev => {
    const el = ev.target.closest('button,a,.row');
    if (!el) return;
    if (el.dataset.lang) {
      lang = el.dataset.lang;
      try { localStorage.setItem(LANG_KEY, lang); } catch {}
      render(); return;
    }
    if (el.dataset.view) {
      state.view = el.dataset.view;
      history.replaceState(null, '', state.view === 'perati' ? location.pathname : '#' + (state.view === 'lista' ? 'programa' : state.view));
      render();
      if (state.view !== 'perati') window.scrollTo({ top: $('.mast').offsetTop + $('.mast').offsetHeight - $('.top').offsetHeight, behavior: 'smooth' });
      return;
    }
    if (el.dataset.programmeDays) {
      const days = Number(el.dataset.programmeDays);
      if (days !== WEEK_DAYS && days !== MONTH_DAYS) return;
      state.programmeDays = days;
      state.day = 'all';
      try { localStorage.setItem(RANGE_KEY, String(days)); } catch {}
      render(); return;
    }
    if (el.dataset.day) { state.day = el.dataset.day; render(); return; }
    if (el.dataset.cal) {
      calDay = el.dataset.cal; calPicked = true; renderCal();
      document.querySelector('.cal-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (el.dataset.group) { state.group = el.dataset.group; render(); return; }
    if (el.hasAttribute('data-reset')) { state.group = 'todos'; state.day = 'all'; render(); return; }
    if (el.dataset.save) {
      const id = el.dataset.save;
      saved.has(id) ? saved.delete(id) : saved.add(id);
      persist();
      const on = saved.has(id);
      document.querySelectorAll(`[data-save="${CSS.escape(id)}"]`).forEach(b => {
        b.setAttribute('aria-pressed', on);
        if (b.classList.contains('btn')) b.textContent = on ? t().saved : t().save;
      });
      updateSavedCount();
      if (state.view === 'guardados' && !$('#ficha').open) renderList();
      return;
    }
    if (el.hasAttribute('data-close')) { $('#ficha').close(); return; }
    if (el.dataset.open) { openFicha(el.dataset.open); return; }
    if (el.classList.contains('row') && el.dataset.id) openFicha(el.dataset.id);
  });
  $('#ficha').addEventListener('click', e => { if (e.target.id === 'ficha') e.target.close(); });
  $('#ficha').addEventListener('close', () => { openId = null; if (state.view === 'guardados') renderList(); });
  addEventListener('resize', stickyOffset);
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
  if (/^#(mapa|guardados|expos|programa|calendari|ciencia|grups)$/.test(location.hash)) state.view = location.hash === '#programa' ? 'lista' : location.hash.slice(1);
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
      updateCalendarDate();
      showEditions();
    }).finally(() => { refreshing = null; });
    return refreshing;
  }

  function updateCalendarDate() {
    const today = ymd.format(new Date());
    if (today === TODAY) return false;
    TODAY = today;
    if (state.day !== 'all' && (state.day < TODAY || state.day > lastList())) state.day = 'all';
    if (openId && !D.events.some(e => e[0] === openId && e[1] >= TODAY)) $('#ficha').close();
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
