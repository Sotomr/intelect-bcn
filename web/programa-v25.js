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
      navList: 'Programa', navSaved: 'Desats', navExpo: 'Exposicions', navForYou: 'Per a tu',
      navCal: 'Calendari', navScience: 'Ciència', navGroups: 'Grups',
      recoTop: 'No t’ho perdis', recoCount: n => `${n} ${n === 1 ? 'recomanació' : 'recomanacions'}`,
      recoSessions: n => `i ${n} ${n === 1 ? 'sessió' : 'sessions'} més`, recoEmpty: 'Encara no hi ha recomanacions. Mira el programa complet.',
      recoNote: 'Triat automàticament cada dia segons el teu perfil: IA, matemàtiques, física, tecnologia, negoci, geopolítica i filosofia, amb prioritat per als centres de recerca i l’escena jove local.',
      recoSeeAll: 'Tot el programa',
      expoClosing: 'Tanquen aviat', expoOpen: 'Obertes ara', expoSoon: 'Properament',
      expoUntil: (d, m) => `Fins al ${d} ${T.ca.monthOf(m)}`, expoFrom: (d, m) => `Des del ${d} ${T.ca.monthOf(m)}`,
      expoOpens: 'Inaugura', expoLast: 'Últim dia', expoCount: n => `${n} ${n === 1 ? 'exposició' : 'exposicions'}`,
      expoEmpty: 'No s’ha pogut carregar la llista d’exposicions.', expoNote: 'Exposicions dels principals museus i centres d’art, segons l’Agenda Cultural de la Generalitat.',
      calNote: 'Els dies marcats tenen activitats. El número subratllat vol dir que n’hi ha alguna triada per a tu. Toca un dia per veure’l.',
      calPick: 'Triat per a tu', calNone: 'Aquest dia no hi ha cap activitat.',
      sciPlaces: 'On seguir la ciència',
      sciNote: 'Activitats de centres de recerca i divulgació dels pròxims tres mesos. Les fonts es revisen cada dia.',
      grpHead: 'Escena local',
      nextOne: 'Pròxima activitat', noNext: 'Sense data anunciada', sessions: n => `i ${n} ${n === 1 ? 'sessió' : 'sessions'} més`,
      footer: "Comprova sempre l’horari, l’aforament i la inscripció a la web de l’organitzador.",
      days: ['dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.', 'dg.'],
      daysLong: ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'],
      months: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
      monthOf: m => (/^[aeiou]/.test(m) ? 'd’' : 'de ') + m,
      count: n => `${n} ${n === 1 ? 'activitat' : 'activitats'}`,
      loading: 'Carregant el programa…', going: 'Hi vull anar', toCalendar: 'Afegeix al calendari', copyLink: 'Copia l’enllaç', copied: 'Enllaç copiat', copyFail: 'No s’ha pogut copiar', noDesc: 'L’organitzador encara no ha publicat cap resum. A la seva web hi ha els detalls i la inscripció.', whenLabel: 'Quan', orgLabel: 'Organitza',
      span: (a, b, m) => `${a}–${b} ${m}`, spanMonths: (a, m, b, n) => `${a} ${m} – ${b} ${n}`, grpCount: n => `${n} grups`,
      navMore: 'Més', weekPrevShort: 'Anterior', weekNextShort: 'Següent', tomorrow: 'Demà', allTopics: 'Tots els temes', nothing: 'Cap activitat', until: h => `fins ${h}`, details: 'Detalls',
      intro: {
        perati: 'La tria automàtica d’activitats segons els teus interessos, dia per dia.',
        lista: 'Totes les activitats, dia per dia. Toca un dia per anar-hi o baixa per la llista.',
        calendari: 'Els pròxims tres mesos. Toca un dia per veure què hi ha.',
        ciencia: 'Física, matemàtiques, astronomia i IA, i els centres que val la pena seguir.',
        grups: 'Cercles de l’escena local que val la pena seguir, amb la seva pròxima activitat.',
        expos: 'Què es pot veure ara als museus i centres d’art, i què tanca aviat.',
        guardados: 'Les activitats que has desat. Es guarden en aquest dispositiu.',
      },
      weekThis: 'Aquesta setmana', weekNext: 'Setmana vinent', weekGo: 'Setmana següent', weekBack: 'Setmana anterior',
      checked: d => `Fonts revisades automàticament el ${d}.`, lastKnown: 'Última dada confirmada. Comprova l’anunci original.', cacheNotice: 'No s’ha pogut actualitzar tota l’agenda. Algunes activitats provenen de l’última còpia verificada.', doors: h => `Obertura de portes a les ${h}.`, all: 'Tot', today: 'Avui', todayShort: 'avui',
      tags: { ideas: 'Idees', ciencia: 'Ciència', tech: 'Tecnologia', cultura: 'Cultura' },
      tbc: 'Hora per confirmar',
      dayHead: (d, m) => `${d} ${m}`,
      empty: 'No hi ha activitats amb aquests filtres.', reset: 'Mostra-ho tot',
      emptySaved: 'Encara no has desat res. Toca «Desa» en una activitat i la trobaràs aquí.',
      save: 'Desa', saved: 'Desat', unsave: 'Treu de desats',
      when: (wd, d, m, s, e) => `${cap(wd)} ${d} ${T.ca.monthOf(m)}${s ? (e ? `, de ${s} a ${e}` : `, a les ${s}`) : ''}`,
      place: 'Lloc', format: 'Format', language: 'Idioma', price: 'Entrada', note: 'Nota',
      web: 'Web de l’organitzador', route: 'Com arribar-hi',
      kinds: { lectura: 'Club de lectura', cineforo: 'Cinefòrum', dialogo: 'Debat', laboratorio: 'Laboratori', charla: 'Xerrada', proyeccion: 'Projecció', taller: 'Taller', congreso: 'Congrés' },
      topics: { 'Literatura': 'Literatura', 'Política e historia': 'Política i història', 'Filosofía': 'Filosofia', 'Cine y medios': 'Cinema i mitjans', 'IA y datos': 'IA i dades', 'Ingeniería': 'Enginyeria', 'Empresa y producto': 'Empresa i producte', 'Ciencia': 'Ciència', 'Ciudad y arquitectura': 'Ciutat i arquitectura', 'Arte y fotografía': 'Art i fotografia', 'Economía': 'Economia', 'Ciencia y sociedad': 'Ciència i societat', 'Arte y sociedad': 'Art i societat', 'Economía e historia': 'Economia i història', 'Música y sonido': 'Música i so', 'Política y economía': 'Política i economia', 'Ideas y cultura': 'Idees i cultura' },
      langs: [[/castellano/gi, 'castellà'], [/catal[aá]n/gi, 'català'], [/ingl[eé]s/gi, 'anglès'], [/subt[ií]tulos en/gi, 'subtítols en'], [/franc[eé]s/gi, 'francès']],
      title: 'Vivere et Cogitare, programa de la setmana',
    },
    en: {
      skip: 'Skip to programme', views: 'Views', filters: 'Filters',
      navList: 'Programme', navSaved: 'Saved', navExpo: 'Exhibitions', navForYou: 'For you',
      navCal: 'Calendar', navScience: 'Science', navGroups: 'Groups',
      recoTop: 'Don’t miss', recoCount: n => `${n} ${n === 1 ? 'pick' : 'picks'}`,
      recoSessions: n => `and ${n} more ${n === 1 ? 'session' : 'sessions'}`, recoEmpty: 'No recommendations yet. See the full programme.',
      recoNote: 'Picked automatically every day from your profile: AI, maths, physics, technology, business, geopolitics and philosophy, with priority for research centres and the local young scene.',
      recoSeeAll: 'Full programme',
      expoClosing: 'Closing soon', expoOpen: 'On now', expoSoon: 'Opening soon',
      expoUntil: (d, m) => `Until ${m} ${d}`, expoFrom: (d, m) => `From ${m} ${d}`,
      expoOpens: 'Opens', expoLast: 'Last day', expoCount: n => `${n} ${n === 1 ? 'exhibition' : 'exhibitions'}`,
      expoEmpty: 'The exhibitions list could not be loaded.', expoNote: 'Exhibitions at the main museums and art centres, from the Generalitat’s cultural agenda.',
      calNote: 'Marked days have events. An underlined number means one of them was picked for you. Tap a day to see it.',
      calPick: 'Picked for you', calNone: 'Nothing on this day.',
      sciPlaces: 'Where to follow science',
      sciNote: 'Events at research and outreach centres over the next three months. Sources are checked every day.',
      grpHead: 'Local scene',
      nextOne: 'Next event', noNext: 'No date announced', sessions: n => `and ${n} more ${n === 1 ? 'session' : 'sessions'}`,
      footer: 'Always check times, capacity and registration on the organiser’s website.',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      daysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      count: n => `${n} ${n === 1 ? 'event' : 'events'}`,
      loading: 'Loading the programme…', going: 'I want to go', toCalendar: 'Add to calendar', copyLink: 'Copy link', copied: 'Link copied', copyFail: 'Could not copy', noDesc: 'The organiser has not published a summary yet. Details and registration are on their website.', whenLabel: 'When', orgLabel: 'Organiser',
      span: (a, b, m) => `${m} ${a}–${b}`, spanMonths: (a, m, b, n) => `${m} ${a} – ${n} ${b}`, grpCount: n => `${n} groups`,
      navMore: 'More', weekPrevShort: 'Previous', weekNextShort: 'Next', tomorrow: 'Tomorrow', allTopics: 'All topics', nothing: 'No events', until: h => `to ${h}`, details: 'Details',
      intro: {
        perati: 'Events picked automatically for your interests, day by day.',
        lista: 'Every event, day by day. Tap a day to jump to it, or scroll down the list.',
        calendari: 'The next three months. Tap a day to see what is on.',
        ciencia: 'Physics, maths, astronomy and AI, and the centres worth following.',
        grups: 'Local circles worth following, each with its next event.',
        expos: 'What is on at museums and art centres, and what closes soon.',
        guardados: 'The events you saved. They are kept on this device.',
      },
      weekThis: 'This week', weekNext: 'Next week', weekGo: 'Next week', weekBack: 'Previous week',
      checked: d => `Sources checked automatically on ${d}.`, lastKnown: 'Last confirmed listing. Check the original announcement.', cacheNotice: 'The full programme could not be refreshed. Some listings are from the last verified copy.', doors: h => `Doors open at ${h}.`, all: 'All', today: 'Today', todayShort: 'today',
      tags: { ideas: 'Ideas', ciencia: 'Science', tech: 'Tech', cultura: 'Culture' },
      tbc: 'Time to be confirmed',
      dayHead: (d, m) => `${m} ${d}`,
      empty: 'No events match these filters.', reset: 'Show everything',
      emptySaved: 'Nothing saved yet. Tap “Save” on an event and you will find it here.',
      save: 'Save', saved: 'Saved', unsave: 'Remove from saved',
      when: (wd, d, m, s, e) => `${wd}, ${m} ${d}${s ? (e ? `, ${s} to ${e}` : ` at ${s}`) : ''}`,
      place: 'Venue', format: 'Format', language: 'Language', price: 'Admission', note: 'Note',
      web: 'Organiser’s website', route: 'Directions',
      kinds: { lectura: 'Book club', cineforo: 'Film forum', dialogo: 'Debate', laboratorio: 'Lab', charla: 'Talk', proyeccion: 'Screening', taller: 'Workshop', congreso: 'Conference' },
      topics: { 'Literatura': 'Literature', 'Política e historia': 'Politics and history', 'Filosofía': 'Philosophy', 'Cine y medios': 'Film and media', 'IA y datos': 'AI and data', 'Ingeniería': 'Engineering', 'Empresa y producto': 'Business and product', 'Ciencia': 'Science', 'Ciudad y arquitectura': 'City and architecture', 'Arte y fotografía': 'Art and photography', 'Economía': 'Economics', 'Ciencia y sociedad': 'Science and society', 'Arte y sociedad': 'Art and society', 'Economía e historia': 'Economics and history', 'Música y sonido': 'Music and sound', 'Política y economía': 'Politics and economics', 'Ideas y cultura': 'Ideas and culture' },
      langs: [[/castellano/gi, 'Spanish'], [/catal[aá]n/gi, 'Catalan'], [/ingl[eé]s/gi, 'English'], [/subt[ií]tulos en/gi, 'subtitles in'], [/franc[eé]s/gi, 'French']],
      title: 'Vivere et Cogitare, this week’s programme',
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

  // Lists run to the last day with data; the strip shows the seven days around the reader.
  const WEEK_DAYS = 7;
  const state = { view: 'perati', group: 'todos', week: 0 };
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
    document.querySelectorAll('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  }

  /* ── Masthead and strips ── */
  // The strip of light shows what the current view is made of: the seven days of a
  // week, the months of the calendar, or the groups of exhibitions.
  const DATED = ['lista', 'perati', 'guardados', 'ciencia'];
  const FILTERED = ['lista', 'perati', 'guardados', 'calendari'];
  const light = window.Cortina({
    stage: $('#stage'), stick: $('#stick'), header: $('.top'), intro: $('#intro'), chips: $('#topics'),
    onPick(key) {
      if (state.view === 'calendari') { pickMonth(key); return; }
      const sec = sections().find(s => s.dataset.at === String(key));
      if (sec) { setOpen(sec.dataset.at); light.goTo(sec === sections()[0] ? null : sec); }
    },
    onSwipe(step) { if (DATED.includes(state.view)) goWeek(step); },
    // The reader's position in the page opens the matching strip and turns the week.
    onScroll(y) {
      if (state.view === 'calendari') return;
      let at = null;
      for (const s of sections()) { if (s.offsetTop <= y || !at) at = s; else break; }
      if (at) setOpen(at.dataset.at);
    },
  });
  const viewEl = () => $('#' + ({ lista: 'programa', guardados: 'programa' }[state.view] || state.view));
  let secs = [];
  const sections = () => secs;
  let openKey = null;
  const weekOf = d => Math.floor((toDate(d) - toDate(TODAY)) / 864e5 / WEEK_DAYS);
  function setOpen(key) {
    if (key === openKey) return;
    openKey = key;
    if (DATED.includes(state.view) && isDay(key) && weekOf(key) !== state.week) { state.week = weekOf(key); renderStrips(); return; }
    light.open(key);
  }
  const spanOf = w => {
    const first = addDays(TODAY, WEEK_DAYS * w), last = addDays(first, WEEK_DAYS - 1);
    return month(first) === month(last) ? t().span(dayNum(first), dayNum(last), month(last)) : t().spanMonths(dayNum(first), short(month(first)), dayNum(last), short(month(last)));
  };
  const weekName = w => w === 0 ? t().weekThis : w === 1 ? t().weekNext : '';
  const short = m => m.slice(0, 3);
  function renderStrips() {
    const v = state.view;
    $('#week').hidden = !DATED.includes(v);
    if (DATED.includes(v)) {
      const n = d => counts.get(d) || 0;
      light.set(listDays().map((d, i) => ({
        key: d, small: d === TODAY ? t().today : innerWidth < 720 ? t().days[wdIndex(d)].replace('.', '') : cap(t().daysLong[wdIndex(d)]), big: String(dayNum(d)),
        title: cap(d === TODAY ? t().today : t().daysLong[wdIndex(d)]), note: v === 'perati' ? t().recoCount(n(d)) : t().count(n(d)),
        label: `${t().daysLong[wdIndex(d)]} ${t().dayHead(dayNum(d), month(d))}, ${t().count(n(d))}`, on: n(d) > 0, n: n(d), none: t().nothing, at: state.week * WEEK_DAYS + i,
      })), openKey, ready && !secs.length);
      $('#week-label').innerHTML = weekName(state.week) ? `<b>${weekName(state.week)}</b> <span>${spanOf(state.week)}</span>` : `<b>${spanOf(state.week)}</b>`;
      $('#week-today').hidden = state.week === 0;
      const dated = secs.filter(s => isDay(s.dataset.at));
      const before = state.week > 0, after = dated.some(s => weekOf(s.dataset.at) > state.week);
      $('#week-prev').disabled = !before; $('#week-next').disabled = !after;
      $('#week-prev').setAttribute('aria-label', t().weekBack); $('#week-next').setAttribute('aria-label', t().weekGo);
      return;
    }
    if (v === 'calendari') {
      light.set(calMonths().map((m, i) => {
        const c = calVisible().filter(e => e.date.startsWith(m)).length;
        return { key: m, small: String(year(m + '-01')), big: cap(short(month(m + '-01'))), title: cap(month(m + '-01')), note: t().count(c), label: `${month(m + '-01')} ${year(m + '-01')}, ${t().count(c)}`, on: c > 0, n: c / 12, none: t().nothing, at: i * 2 };
      }), calDay ? calDay.slice(0, 7) : null, true);
    } else if (v === 'expos') {
      const b = expoBlocks();
      light.set(b.length ? b.map(([head, list], i) => ({ key: String(i), small: head, big: String(list.length), title: head, note: t().expoCount(list.length), label: `${head}, ${t().expoCount(list.length)}`, on: true, n: 5, at: i * 2 + 1 }))
        : [{ key: '0', small: '', big: t().navExpo, title: '', note: '', label: t().navExpo, on: true, at: 1 }], openKey ?? '0', true);
    } else {
      light.set([{ key: 'grups', small: '', big: t().navGroups, title: t().grpHead, note: t().grpCount(GROUPS.length), label: t().navGroups, on: true, n: 5, at: 4 }], 'grups', true);
    }
  }
  function renderControls() {
    $('#topics').hidden = !FILTERED.includes(state.view);
    $('#bar').hidden = !FILTERED.includes(state.view) && !DATED.includes(state.view);
    $('#topics').querySelectorAll('.chip').forEach(b => b.remove());
    $('#topics').insertAdjacentHTML('beforeend', GROUP_KEYS.map(k => `<button type="button" class="chip" data-group="${k}" aria-pressed="${state.group === k}">${k === 'todos' ? t().allTopics : t().tags[k]}</button>`).join(''));
    $('#topics').setAttribute('aria-label', t().filters);
    $('#topics').style.setProperty('--goo', state.group === 'todos' ? 'var(--ink)' : `var(--${state.group})`);
    $('#titular').textContent = t()[NAV[state.view]];
    $('#intro-text').textContent = t().intro[state.view];
  }
  const NAV = { perati: 'navForYou', lista: 'navList', calendari: 'navCal', ciencia: 'navScience', grups: 'navGroups', expos: 'navExpo', guardados: 'navSaved' };

  /* ── Rows ── */
  // A pick of the day that is not on the programme still opens, saves nothing and links out.
  const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4h11v16L12 16l-5.5 4z"/></svg>';
  let PICK_OF = new Map();
  const linkPicks = () => { PICK_OF = new Map(); RECO.forEach(p => { const e = recoEvent(p); if (e) PICK_OF.set(e.id, p); }); };
  const same = (a, b) => { const x = norm(a), y = norm(b); return !y || x.includes(y) || (x.length > 5 && y.includes(x)); };
  function row(e, big) {
    const p = placeOf(e.place), pick = e.pick || PICK_OF.get(e.id);
    const name = clean(e.where || p.name), where = [name, p.area && !norm(name).includes(norm(p.area)) ? p.area : ''].filter(Boolean).join(', ');
    const org = clean(e.org);
    // Every event gets its area from its topic, so new feed events are tagged with no extra work.
    const g = e.pick ? recoGroup(e.pick, null) : groupOf(e.topic, e.title);
    const on = saved.has(e.id), forYou = state.view === 'perati';
    const why = forYou && pick ? pick.reasons.map(r => r[lang] || r.ca).join(', ') : '';
    const more = e.more?.length ? t().sessions(e.more.length) + (e.more.some(Boolean) ? ': ' + e.more.filter(Boolean).join(', ') : '') : pick && forYou && pick.sessions > 1 ? t().recoSessions(pick.sessions - 1) : '';
    return `<li class="row${big ? ' big' : ''}" data-row="${esc(e.id)}"><div class="hd">
      <time datetime="${e.date}T${e.start || '00:00'}">${e.start || `<small>${t().tbc}</small>`}${e.start && e.end ? `<small>${t().until(e.end)}</small>` : ''}</time>
      <div class="tx">${big ? `<p class="top-pick">${t().recoTop}</p>` : ''}<button type="button" class="t" aria-expanded="false">${esc(clean(e.title))}</button>
        ${where ? `<p class="v">${esc(where)}</p>` : ''}${org && !same(where, org) ? `<p class="o">${esc(org)}</p>` : ''}
        ${more ? `<p class="o">${esc(more)}</p>` : ''}
        ${big && pick?.summary ? `<p class="sum">${esc(pick.summary)}</p>` : ''}
        ${pick && !forYou ? `<p class="mine">${t().calPick}</p>` : ''}${why ? `<p class="o why">${esc(why)}</p>` : ''}</div>
      <span class="k"><span class="tag ${g}"><i>${esc(t().tags[g])}</i></span></span>
      ${e.pick ? '<span></span>' : `<button type="button" class="s" data-save="${esc(e.id)}" aria-pressed="${on}" aria-label="${on ? t().unsave : t().save}: ${esc(e.title)}">${MARK}<span>${on ? t().saved : t().save}</span></button>`}
      <span class="chev" aria-hidden="true"><span>${t().details}</span><svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg></span>
    </div><div class="x"><div></div></div></li>`;
  }
  // "Avui, dijous 31 de desembre": near days are named, the rest carry the full date.
  const dayLine = d => {
    const near = d === TODAY ? t().today : d === addDays(TODAY, 1) ? t().tomorrow : '', full = t().when(t().daysLong[wdIndex(d)], dayNum(d), month(d), '', '');
    return near ? `${near}, ${lang === 'ca' ? full.charAt(0).toLowerCase() + full.slice(1) : full}` : full;
  };
  function grouped(list, big) {
    const by = new Map();
    list.forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    // A heavy rule and the week's name where one week ends and the next begins.
    let week = list.length ? weekOf(list[0].date) : 0;
    const turn = d => { const w = weekOf(d); if (state.view === 'calendari' || w === week) return ''; week = w; return `<p class="turn">${weekName(w) || spanOf(w)}</p>`; };
    return [...by].map(([d, l]) => `${turn(d)}<section class="sec" data-at="${d}"><h2>${dayLine(d)} <small>${t().count(l.length)}</small></h2>${expoMarks(d)}
      <ol>${l.map(e => row(e, big && big(e))).join('')}</ol></section>`).join('');
  }
  const none = (text, extra = '') => `<div class="none"><p>${ready ? text : t().loading}</p>${ready ? extra : ''}</div>`;
  const resetBtn = () => state.group === 'todos' ? '' : `<button type="button" class="link" data-reset>${t().reset}</button>`;

  /* ── Exhibitions ── */
  // On the programme, a day shows the exhibitions that open or close on it.
  function expoMarks(d) {
    if (!['lista', 'calendari'].includes(state.view) || !['todos', 'cultura'].includes(state.group)) return '';
    const marks = EXPOS.filter(x => (x.start === d && x.start >= TODAY) || x.end === d).slice(0, 4);
    return marks.length ? `<ul class="marks">${marks.map(x => `<li><b>${x.end === d ? t().expoLast : t().expoOpens}</b> <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>, ${esc(x.venue)}</li>`).join('')}</ul>` : '';
  }
  function expoBlocks() {
    const soonEnd = addDays(TODAY, 14), open = EXPOS.filter(x => x.start <= TODAY);
    const until = x => t().expoUntil(dayNum(x.end), month(x.end));
    return [
      [t().expoClosing, open.filter(x => x.end <= soonEnd), until],
      [t().expoOpen, open.filter(x => x.end > soonEnd), until],
      [t().expoSoon, EXPOS.filter(x => x.start > TODAY).sort((a, b) => a.start.localeCompare(b.start)), x => t().expoFrom(dayNum(x.start), month(x.start))],
    ].filter(([, list]) => list.length);
  }
  function renderExpos() {
    if (!EXPOS.length) return none(t().expoEmpty);
    return expoBlocks().map(([head, list, when], i) => `<section class="sec" data-at="${i}"><h2>${esc(head)} <small>${t().expoCount(list.length)}</small></h2>
      <ol>${list.map(x => `<li class="row wide"><div class="hd"><time datetime="${x.end}">${esc(when(x))}</time>
        <div class="tx"><a class="t" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><p class="v">${esc(x.venue)}</p></div></div></li>`).join('')}</ol></section>`).join('')
      + `<p class="note">${t().expoNote}</p>`;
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
  const recoItems = () => RECO.filter(p => p.date >= TODAY).map((p, i) => {
    const e = recoEvent(p);
    return e ? { ...e, start: e.start || p.time } : { id: 'pick-' + i, date: p.date, start: p.time, end: '', title: p.title, org: p.organizer, where: p.venue, desc: p.summary, url: p.url, extra: {}, pick: p };
  }).filter((e, i, all) => all.findIndex(x => x.id === e.id) === i)
    .filter(e => state.group === 'todos' || (e.pick ? recoGroup(e.pick, null) : groupOf(e.topic, e.title)) === state.group)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  function renderReco() {
    const list = recoItems();
    if (!list.length) return none(state.group === 'todos' ? t().recoEmpty : t().empty, resetBtn() || `<button type="button" class="link" data-view="lista">${t().recoSeeAll}</button>`);
    return grouped(list, e => (e.pick || PICK_OF.get(e.id))?.highlight)
      + `<p class="note">${t().recoNote} <button type="button" class="link" data-view="lista">${t().recoSeeAll}</button></p>`;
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
    if (state.view === 'guardados') {
      const list = ALL.filter(e => saved.has(e.id)).filter(byGroup);
      return list.length ? grouped(list) : none(state.group === 'todos' ? t().emptySaved : t().empty, resetBtn() || `<button type="button" class="link" data-view="lista">${t().recoSeeAll}</button>`);
    }
    const list = ALL.filter(byGroup);
    return list.length ? grouped(list) : none(t().empty, resetBtn());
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
  function pickMonth(m) {
    const first = calVisible().find(e => e.date.startsWith(m));
    if (first) pickDay(first.date);
    const sec = document.querySelector(`.month[data-month="${m}"]`);
    if (sec) light.goTo(sec);
  }
  function pickDay(d) {
    calDay = d; calPicked = true;
    paint(); renderStrips();
  }
  function renderCal() {
    const by = new Map(), picks = new Set(RECO.map(p => p.date));
    calVisible().forEach(e => { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); });
    // Until the reader picks a day, show the first day that has something on.
    if (!calPicked || !calDay || calDay < TODAY || calDay > lastCal()) calDay = [...by.keys()][0] || TODAY;
    const head = t().days.map(d => `<span aria-hidden="true">${esc(d.replace('.', ''))}</span>`).join('');
    const grid = calMonths().map(m => {
      const first = m + '-01', end = toDate(first); end.setUTCMonth(end.getUTCMonth() + 1); end.setUTCDate(0);
      // In the current month, start at this week's Monday: past weeks are noise.
      const from = m === TODAY.slice(0, 7) && mondayOf(TODAY) > first ? dayNum(mondayOf(TODAY)) : 1;
      const cells = [...Array(from === 1 ? wdIndex(first) : 0)].map(() => '<span></span>');
      for (let i = from; i <= end.getUTCDate(); i++) {
        const d = m + '-' + String(i).padStart(2, '0'), n = (by.get(d) || []).length, out = d < TODAY || d > lastCal();
        const label = `${t().daysLong[wdIndex(d)]} ${i}, ${t().count(n)}${picks.has(d) ? ', ' + t().calPick : ''}`;
        cells.push(`<button type="button" class="cal${n ? ' has h' + (n > 7 ? 3 : n > 3 ? 2 : 1) : ''}${d === TODAY ? ' now' : ''}${picks.has(d) && !out ? ' pick' : ''}" data-cal="${d}" aria-pressed="${d === calDay}" aria-label="${esc(label)}" ${out ? 'disabled' : ''}><b>${i}</b>${n ? `<i>${n}</i>` : ''}</button>`);
      }
      return `<section class="month" data-month="${m}"><h2>${esc(cap(month(first)))} ${year(first)}</h2><div class="grid">${head}${cells.join('')}</div></section>`;
    }).join('');
    const day = by.get(calDay) || [];
    return `<div class="months">${grid}</div><p class="note">${t().calNote}</p>
      <div class="cal-detail">${day.length ? grouped(day) : `<section class="sec"><h2>${dayLine(calDay)}</h2>${expoMarks(calDay)}<p class="o">${t().calNone}</p></section>`}</div>`;
  }

  /* ── Science and Groups: live events plus a curated directory ── */
  const nextFor = (re, list) => list.find(e => re.test(norm(e.org + ' ' + placeOf(e.place).name)));
  function dirRow(item, list) {
    const e = nextFor(item.match, list);
    return `<li class="row dir"${e ? ` data-row="${esc(e.id)}"` : ''}><div class="hd">
      <time${e ? ` datetime="${e.date}"` : ''}>${e ? esc(t().dayHead(dayNum(e.date), short(month(e.date)))) : '–'}</time>
      <div class="tx"><a class="t" href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.name)}</a>
        <p class="v">${esc(item[lang] || item.ca)}</p>
        ${e ? `<p class="next">${t().nextOne}: <button type="button" class="link" data-toggle aria-expanded="false">${esc(clean(e.title))}</button></p>` : `<p class="o">${t().noNext}</p>`}</div>
    </div>${e ? '<div class="x"><div></div></div>' : ''}</li>`;
  }
  const sciEvents = () => ALL.filter(e => e.date <= lastCal() && groupOf(e.topic, e.title) === 'ciencia');
  function renderScience() {
    const list = sciEvents();
    return `${list.length ? grouped(list) : none(t().empty)}<p class="note">${t().sciNote}</p>
      <section class="sec" id="sci-places"><h2>${t().sciPlaces}</h2><ol>${SCIENCE_PLACES.map(x => dirRow(x, list)).join('')}</ol></section>`;
  }
  function renderGroups() {
    const list = ALL.filter(e => e.date <= lastCal());
    return `<section class="sec"><ol>${GROUPS.map(x => dirRow(x, list)).join('')}</ol></section>`;
  }

  /* ── Detail: opens inside its own row ── */
  let openRow = null;
  const eventOf = id => (state.view === 'perati' ? recoItems().find(e => e.id === id) : null) || ALL.find(e => e.id === id);
  const mapsUrl = (e, p) => {
    // Keep the room in the detail, out of the street address sent to Maps.
    const name = e.where || p.name || '', destination = name.replace(/ · Aula [A-Z]?\d+(?:[.-]\d+)?[A-Z]?$/i, '');
    return p.addr || destination ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent([destination, p.addr, /\bBarcelona$/i.test(p.addr || destination) ? '' : 'Barcelona'].filter(Boolean).join(', ')) : '';
  };
  function detail(e, dir) {
    const p = placeOf(e.place), pick = e.pick || PICK_OF.get(e.id);
    const extra = Object.entries(e.extra || {}).filter(([k, v]) => typeof v === 'string' && v && !/label|status/i.test(k)).slice(0, 2).map(([, v]) => clean(v));
    const auto = e.extra?.auto;
    if (auto?.doors) extra.unshift(t().doors(auto.doors));
    if (auto?.lastKnown) extra.push(t().lastKnown);
    const format = [e.kind && kindLabel(e.kind), e.topic && topicLabel(e.topic)].filter(Boolean).join(', ');
    const name = clean(e.where || p.name);
    const facts = [
      [t().whenLabel, t().when(t().daysLong[wdIndex(e.date)], dayNum(e.date), month(e.date), e.start, e.end)],
      [t().place, [name, clean(p.addr), p.area].filter(Boolean).join(', ')],
      [t().orgLabel, dir ? clean(e.org) : ''], [t().format, format], [t().language, e.lang ? langText(e.lang) : ''], [t().price, clean(e.price)],
      ...extra.map(v => [t().note, v]),
    ].filter(([, v]) => v);
    const desc = e.desc || pick?.summary || '', shown = state.view === 'perati' && pick?.highlight && desc === pick.summary;
    const maps = mapsUrl(e, p);
    const items = [
      e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${t().web}</a>` : '',
      maps ? `<a href="${esc(maps)}" target="_blank" rel="noopener">${t().route}</a>` : '',
      `<button type="button" data-ics>${t().toCalendar}</button>`,
      e.url ? `<button type="button" data-copy>${t().copyLink}</button>` : '',
    ].filter(Boolean);
    return `${shown ? '' : `<p class="desc">${esc(clean(desc) || t().noDesc)}</p>`}
      <dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <div class="menu" style="--n:${items.length}"><button type="button" data-menu aria-expanded="false">${t().going}</button><div>${items.join('')}</div></div>`;
  }
  function closeMenus() {
    document.querySelectorAll('.menu.on').forEach(m => { m.classList.remove('on'); m.firstElementChild.setAttribute('aria-expanded', 'false'); });
  }
  function toggleRow(r, force) {
    const mark = (el, on) => { el.classList.toggle('on', on); el.querySelector('[aria-expanded]')?.setAttribute('aria-expanded', on); };
    const on = force ?? !r.classList.contains('on');
    document.querySelectorAll('.row.on').forEach(o => { if (o !== r) mark(o, false); });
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
  let counts = new Map();
  const VIEWS = { lista: renderList, guardados: renderList, perati: renderReco, expos: renderExpos, calendari: renderCal, ciencia: renderScience, grups: renderGroups };
  // Paint the view's list; an unchanged list keeps its open row and its place.
  function paint() {
    const el = viewEl(), html = VIEWS[state.view]();
    if (el.painted !== html) { el.innerHTML = html; el.painted = html; }
    secs = [...el.querySelectorAll('.sec[data-at]')];
    counts = new Map(secs.map(s => [s.dataset.at, s.querySelectorAll('.row').length]));
    if (openRow) {
      const r = [...el.querySelectorAll('.row[data-row]')].find(x => x.dataset.row === openRow.id && x.classList.contains('dir') === openRow.dir);
      if (r && !r.classList.contains('on')) toggleRow(r, true);
    }
    light.rows(el);
  }
  function render() {
    applyStatic();
    linkPicks();
    renderControls();
    const el = viewEl();
    document.querySelectorAll('main > .view').forEach(s => { s.hidden = s !== el; if (s.hidden) { s.innerHTML = ''; s.painted = null; } });
    document.querySelectorAll('.views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === state.view));
    $('#more').classList.toggle('here', ['ciencia', 'grups', 'expos'].includes(state.view)); $('#more').removeAttribute('aria-pressed');
    paint();
    if (state.view !== 'calendari' && !secs.some(s => s.dataset.at === openKey)) {
      const near = secs.find(s => openKey && s.dataset.at >= openKey) || secs[0];
      openKey = near ? near.dataset.at : null;
      state.week = openKey && isDay(openKey) ? weekOf(openKey) : 0;
    } else if (isDay(openKey)) state.week = weekOf(openKey);
    renderStrips();
    light.chips();
    updateSavedCount();
    renderChecked();
  }
  function goWeek(step) {
    const week = Math.max(0, state.week + step), start = addDays(TODAY, WEEK_DAYS * week);
    const dated = secs.filter(s => isDay(s.dataset.at));
    let sec = dated.find(s => s.dataset.at >= start);
    if (step < 0) {
      // Skip weeks with nothing on: land on the first day of the closest earlier one.
      const last = dated.filter(s => weekOf(s.dataset.at) <= week).pop();
      if (last) sec = dated.find(s => weekOf(s.dataset.at) === weekOf(last.dataset.at));
    }
    if (sec) { setOpen(sec.dataset.at); light.goTo(sec === secs[0] ? null : sec); }
  }

  /* ── Events ── */
  function setMore(on) { $('.views').classList.toggle('open', on); $('#more').setAttribute('aria-expanded', on); }
  function toggleSave(id, ev) {
    saved.has(id) ? saved.delete(id) : saved.add(id);
    persist();
    const on = saved.has(id);
    document.querySelectorAll(`[data-save="${CSS.escape(id)}"]`).forEach(b => {
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^[^:]+/, on ? t().unsave : t().save));
      b.querySelector('span').textContent = on ? t().saved : t().save;
    });
    updateSavedCount();
    if (on) { const b = ev.target.getBoundingClientRect(); light.wave(ev.clientX || b.left, ev.clientY || b.top); }
    else if (state.view === 'guardados') render();
  }
  document.addEventListener('click', ev => {
    const el = ev.target.closest('button,a,.hd');
    if (!ev.target.closest('.menu')) closeMenus();
    if (!ev.target.closest('#more')) setMore(false);
    if (!el) return;
    if (el.dataset.lang) {
      lang = el.dataset.lang;
      try { localStorage.setItem(LANG_KEY, lang); } catch {}
      render(); return;
    }
    if (el.id === 'more') { setMore(!$('.views').classList.contains('open')); return; }
    if (el.hasAttribute('data-today')) { if (secs[0]) setOpen(secs[0].dataset.at); light.goTo(null); return; }
    if (el.dataset.view) {
      state.view = el.dataset.view;
      history.replaceState(null, '', state.view === 'perati' ? location.pathname : '#' + (state.view === 'lista' ? 'programa' : state.view));
      openRow = null; openKey = null;
      light.goTo(null, true); render(); light.nudge();
      return;
    }
    if (el.dataset.week) { goWeek(Number(el.dataset.week)); return; }
    if (el.dataset.cal) {
      pickDay(el.dataset.cal);
      light.goTo(document.querySelector('.cal-detail'));
      return;
    }
    if (el.dataset.group || el.hasAttribute('data-reset')) {
      state.group = el.dataset.group || 'todos';
      openRow = null; render(); light.nudge();
      // Stay on the same day, or the next one with something on that topic.
      if (state.view !== 'calendari' && scrollY > 0) { const s = secs.find(x => x.dataset.at === openKey); light.goTo(s === secs[0] ? null : s, true); }
      return;
    }
    if (el.dataset.save) { toggleSave(el.dataset.save, ev); return; }
    if (el.hasAttribute('data-menu')) {
      el.parentNode.classList.add('on'); el.setAttribute('aria-expanded', 'true');
      el.nextElementSibling.firstElementChild?.focus({ preventScroll: true });
      return;
    }
    if (el.hasAttribute('data-ics')) { const e = openRow && eventOf(openRow.id); if (e) saveIcs(e); return; }
    if (el.hasAttribute('data-copy')) {
      const e = openRow && eventOf(openRow.id);
      Promise.resolve().then(() => navigator.clipboard.writeText(e.url)).then(() => { el.textContent = t().copied; }, () => { el.textContent = t().copyFail; });
      return;
    }
    if (el.tagName === 'A') return;
    const r = el.closest('.row[data-row]');
    if (r && !el.closest('.x') && !String(getSelection())) toggleRow(r);
  });
  document.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape') return;
    if ($('.views').classList.contains('open')) { setMore(false); $('#more').focus(); return; }
    const m = document.querySelector('.menu.on');
    if (m) { closeMenus(); m.firstElementChild.focus(); }
    else { const r = document.querySelector('.row.on'); if (r) { toggleRow(r, false); r.querySelector('[aria-expanded]')?.focus(); } }
  });
  // The hairline of a row lights up where the pointer is.
  document.addEventListener('pointermove', ev => {
    const r = ev.pointerType === 'mouse' && ev.target.closest?.('.row');
    if (r) r.style.setProperty('--mx', ev.clientX - r.getBoundingClientRect().left + 'px');
  }, { passive: true });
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
  if (/^#(mapa|guardados|expos|programa|calendari|ciencia|grups)$/.test(location.hash)) state.view = ['#programa', '#mapa'].includes(location.hash) ? 'lista' : location.hash.slice(1);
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
