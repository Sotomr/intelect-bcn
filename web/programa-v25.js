/* Intelect BCN, programa setmanal (v25) */
(() => {
  'use strict';
  const baseEvents = Array.isArray(window.INTELECT?.events) ? window.INTELECT.events.slice() : [];
  const basePlaces = window.INTELECT?.places || {};
  const D = { events: baseEvents.slice() };
  let places = { ...basePlaces };
  const SAVE_KEY = 'intelect-saved-v10';
  const LANG_KEY = 'intelect-lang';
  const RANGE_KEY = 'intelect-programme-days';
  const TZ = 'Europe/Madrid';

  /* ── Texts ── */
  const T = {
    ca: {
      skip: 'Salta al programa', views: 'Vistes', more: 'Altres seccions', filters: 'Filtres',
      navList: 'Programa', navMap: 'Mapa', navSaved: 'Desats', navExpo: 'Exposicions', navForYou: 'Per a tu',
      recoTop: 'No t’ho perdis', recoMore: 'També per a tu', recoCount: n => `${n} ${n === 1 ? 'recomanació' : 'recomanacions'}`,
      recoSessions: n => `i ${n} ${n === 1 ? 'sessió' : 'sessions'} més`, recoEmpty: 'Encara no hi ha recomanacions. Mira el programa complet.',
      recoNote: 'Triat automàticament cada dia segons el teu perfil: IA, matemàtiques, física, tecnologia, negoci, geopolítica i filosofia, amb prioritat per als centres de recerca i l’escena jove local.',
      recoSeeAll: 'Tot el programa',
      expoClosing: 'Tanquen aviat', expoOpen: 'Obertes ara', expoSoon: 'Properament',
      expoUntil: (d, m) => `Fins al ${d} ${T.ca.monthOf(m)}`, expoFrom: (d, m) => `Des del ${d} ${T.ca.monthOf(m)}`,
      expoOpens: 'Inaugura', expoLast: 'Últim dia', expoCount: n => `${n} ${n === 1 ? 'exposició' : 'exposicions'}`,
      expoEmpty: 'No s’ha pogut carregar la llista d’exposicions.', expoNote: 'Exposicions dels principals museus i centres d’art, segons l’Agenda Cultural de la Generalitat.',
      moreScience: 'Ciència', moreGroups: 'Grups', moreRoute: 'Recorregut',
      prevWeek: 'Setmana anterior', nextWeek: 'Setmana següent',
      lede: 'Conferències, debats i ciència a Barcelona, amb gent que en sap. Consulta l’accés i la inscripció de cada activitat.',
      footer: "Comprova sempre l’horari, l’aforament i la inscripció a la web de l’organitzador.",
      days: ['dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.', 'dg.'],
      daysLong: ['dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte', 'diumenge'],
      months: ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'],
      monthOf: m => (/^[aeiou]/.test(m) ? 'd’' : 'de ') + m,
      range: (a, b, ma, mb, ya, yb) => ya !== yb ? `Del ${a} ${T.ca.monthOf(ma)} de ${ya} al ${b} ${T.ca.monthOf(mb)} de ${yb}` : ma === mb ? `Del ${a} al ${b} ${T.ca.monthOf(mb)} de ${yb}` : `Del ${a} ${T.ca.monthOf(ma)} al ${b} ${T.ca.monthOf(mb)} de ${yb}`,
      count: n => `${n} ${n === 1 ? 'activitat' : 'activitats'}`,
      h1: { lista: ['Aquesta setmana', 'a <span class="red">Barcelona</span>'], mapa: ['Aquest mes', 'a <span class="red">Barcelona</span>'], guardados: ['Els teus', '<span class="red">plans</span>'], expos: ['Exposicions', 'a <span class="red">Barcelona</span>'], perati: ['Triat', 'per a <span class="red">tu</span>'] },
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
      title: 'Intelect BCN, programa de la setmana',
    },
    en: {
      skip: 'Skip to programme', views: 'Views', more: 'Other sections', filters: 'Filters',
      navList: 'Programme', navMap: 'Map', navSaved: 'Saved', navExpo: 'Exhibitions', navForYou: 'For you',
      recoTop: 'Don’t miss', recoMore: 'Also for you', recoCount: n => `${n} ${n === 1 ? 'pick' : 'picks'}`,
      recoSessions: n => `and ${n} more ${n === 1 ? 'session' : 'sessions'}`, recoEmpty: 'No recommendations yet. See the full programme.',
      recoNote: 'Picked automatically every day from your profile: AI, maths, physics, technology, business, geopolitics and philosophy, with priority for research centres and the local young scene.',
      recoSeeAll: 'Full programme',
      expoClosing: 'Closing soon', expoOpen: 'On now', expoSoon: 'Opening soon',
      expoUntil: (d, m) => `Until ${m} ${d}`, expoFrom: (d, m) => `From ${m} ${d}`,
      expoOpens: 'Opens', expoLast: 'Last day', expoCount: n => `${n} ${n === 1 ? 'exhibition' : 'exhibitions'}`,
      expoEmpty: 'The exhibitions list could not be loaded.', expoNote: 'Exhibitions at the main museums and art centres, from the Generalitat’s cultural agenda.',
      moreScience: 'Science', moreGroups: 'Groups', moreRoute: 'Walks',
      prevWeek: 'Previous week', nextWeek: 'Next week',
      lede: 'Lectures, debates and science in Barcelona, with people who know their subject. Check access and registration for each event.',
      footer: 'Always check times, capacity and registration on the organiser’s website.',
      days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      daysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
      range: (a, b, ma, mb, ya, yb) => ya !== yb ? `${ma} ${a}, ${ya} to ${mb} ${b}, ${yb}` : ma === mb ? `${mb} ${a} to ${b}, ${yb}` : `${ma} ${a} to ${mb} ${b}, ${yb}`,
      count: n => `${n} ${n === 1 ? 'event' : 'events'}`,
      h1: { lista: ['This week', 'in <span class="red">Barcelona</span>'], mapa: ['This month', 'in <span class="red">Barcelona</span>'], guardados: ['Your', '<span class="red">plans</span>'], expos: ['Exhibitions', 'in <span class="red">Barcelona</span>'], perati: ['Picked', 'for <span class="red">you</span>'] },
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
      title: 'Intelect BCN, this week’s programme',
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
  const load = () => {
    ALL = (D.events || []).map(ev).filter(e => e.date >= TODAY)
      .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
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
    const last = state.view === 'mapa' ? lastMap() : lastList();
    const n = state.view === 'guardados' ? ALL.filter(e => saved.has(e.id)).length : ALL.filter(e => e.date <= last).length;
    $('#week-range').textContent = ['guardados', 'expos', 'perati'].includes(state.view) ? '' : t().range(dayNum(TODAY), dayNum(last), month(TODAY), month(last), year(TODAY), year(last));
    $('#week-total').textContent = state.view === 'expos' ? t().expoCount(EXPOS.length) : state.view === 'perati' ? t().recoCount(RECO.length) : t().count(n);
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
    $('.week-nav').hidden = state.view === 'mapa';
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
  const EXPO_FEED = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/current-exhibitions.json';
  const EXPO_API = 'https://api.github.com/repos/Sotomr/intelect-bcn/contents/current-exhibitions.json?ref=intelect-feed';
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
    const when = t().when(t().daysLong[wdIndex(p.date)], dayNum(p.date), month(p.date), '', '');
    const why = p.reasons.map(r => `<li>${esc(r[lang] || r.ca)}</li>`).join('');
    return `<li class="row reco${big ? ' reco-top' : ''}"${e ? ` data-id="${esc(e.id)}"` : ''}>
      <time datetime="${p.date}T${p.time || '00:00'}">${p.time || `<small>${t().tbc}</small>`}</time>
      <div class="body">
        <p class="reco-when">${esc(p.date === TODAY ? t().today : when)}</p>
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
  const RECO_FEED = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/recommendations.json';
  const RECO_API = 'https://api.github.com/repos/Sotomr/intelect-bcn/contents/recommendations.json?ref=intelect-feed';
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
    const isMap = state.view === 'mapa', isSaved = state.view === 'guardados', isExpo = state.view === 'expos', isReco = state.view === 'perati';
    $('.controls').hidden = isSaved || isExpo || isReco;
    $('#programa').hidden = isMap || isExpo || isReco;
    $('#mapa').hidden = !isMap;
    $('#expos').hidden = !isExpo;
    $('#perati').hidden = !isReco;
    document.querySelectorAll('.views button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === state.view));
    if (isMap) renderMap(); else if (isExpo) renderExpos(); else if (isReco) renderReco(); else renderList();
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
  const FEED = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-feed/current-events.json';
  const FEED_API = 'https://api.github.com/repos/Sotomr/intelect-bcn/contents/current-events.json?ref=intelect-feed';
  const FEED_MAX_AGE = 72 * 3600e3, FEED_MAX_BYTES = 2600000;
  const SOURCE_PLACE = { ateneu: 'ateneu', cccb: 'cccb', 'tertulia-atomica': 'cccb', 'can-carol': 'carol', 'cafes-ub': 'altair' };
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
    if (v) {
      for (const [key, p] of Object.entries(places)) {
        const n = norm(Array.isArray(p) ? p[0] : '');
        if (n && (n === v || (v.length >= 6 && n.length >= 6 && (n.includes(v) || v.includes(n))))) return key;
      }
    }
    const home = SOURCE_PLACE[sid];
    if (home && places[home] && (!venue || (sid === 'ateneu' && ROOM.test(venue)) || sid !== 'ateneu')) {
      if (!venue || norm(places[home]?.[0]) === v) return home;
      const key = home + '--' + v.replace(/ /g, '-').slice(0, 60);
      if (!places[key]) { const h = places[home]; places[key] = [h[0] + ', ' + venue, h[1], h[2], h[3], h[4]]; }
      return key;
    }
    const key = 'auto-' + (v.replace(/ /g, '-').slice(0, 60) || 'sense-lloc');
    if (!places[key]) places[key] = [venue, '', ''];
    return key;
  }
  /* ── Editorial file: researched on the web twice a week by a scheduled agent ── */
  const EDITORIAL = 'https://raw.githubusercontent.com/Sotomr/intelect-bcn/refs/heads/intelect-editorial/editorial-events.json';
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

  /* Science, Groups and Walks pages exist only on the Sites deployment that ships data-v7.js. */
  if (!window.INTELECT) document.querySelector('.more')?.remove();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (/^#(mapa|guardados|expos|programa)$/.test(location.hash)) state.view = location.hash === '#programa' ? 'lista' : location.hash.slice(1);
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
