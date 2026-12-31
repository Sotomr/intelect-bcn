// Run by tests/test_taste.py: the on-device recommender must follow what is saved.
const assert = require('node:assert');
const Taste = require('../web/taste.js');
const E = (id, title, org, group, desc = '', prior = 0) => ({ id, date: '2027-01-20', title, org, venue: org, topic: '', kind: 'charla', desc, group, prior });
const events = [
  E('a1', 'Radioastronomia, ¿qué onda?', 'Vil·la Urània', 'ciencia', 'Com s’utilitzen els radiotelescopis'),
  E('a2', 'What Gaia DR4 tell us about black holes and star clusters', 'ICCUB', 'ciencia'),
  E('a3', 'La conspiració dels astres', 'Biblioteques', 'ciencia', 'Astrofísica i astrologia'),
  E('a4', 'Building Discovery Engines for Multi-Messenger Astrophysics', 'ICCUB', 'ciencia'),
  E('a5', 'The lives and afterlives of massive stars', 'ICCUB', 'ciencia'),
  E('c1', 'Chocolat: Presentació i col·loqui a càrrec de Claire Denis', 'Filmoteca', 'cultura', 'Pel·lícula'),
  E('c2', 'Hanyo: projecció i col·loqui', 'Filmoteca', 'cultura', 'Pel·lícula coreana'),
  E('c3', 'Cinefòrum del Col·lectiu Iguana', 'Iguana', 'cultura', 'Cinema d’autor'),
  E('e1', 'Baròmetre d’economia circular', 'Economistes', 'ideas', '', .9),
  E('i1', 'AI Leaders in Tech', 'AI Leaders', 'tech', '', 1),
  E('p1', 'Punt de no retorn: joves i extrema dreta', 'Pati Llimona', 'ideas'),
  E('b1', 'Club de lectura: Mar de fons', 'Casal', 'cultura', 'Llibres'),
];
const now = Date.parse('2027-01-01'), by = id => events.find(e => e.id === id);
const sig = (ids, k = 1, at = now) => Object.fromEntries(ids.map(id => [id, { k, at, title: by(id).title, f: Taste.features(by(id)) }]));
const ids = (s, o) => Taste.recommend(events, s, { now, ...o }).map(r => r.id);

// No saves: exactly the server picks, best first.
assert.deepStrictEqual(ids({}), ['i1', 'e1']);
// Astronomy saves bring astronomy up (a few other picks stay, for variety), across languages, and never what is already saved.
const astro = ids(sig(['a1', 'a3', 'a5']));
assert.strictEqual(astro[0][0], 'a', astro.join());
assert.ok(['a2', 'a4'].every(id => astro.slice(0, 4).includes(id)), astro.join());
assert.ok(!astro.includes('a1'));
// The reason names a saved event.
assert.ok(Taste.recommend(events, sig(['a1', 'a3', 'a5']), { now })[0].like);
// Two unrelated tastes are both served.
const two = ids(sig(['a1', 'a3', 'c1', 'b1'])).slice(0, 4);
assert.ok(two.some(i => i[0] === 'a') && two.some(i => i[0] === 'c'), two.join());
// "Not for me" pushes similar events down.
const rank = s => ids(s, { perOrg: 9 }).indexOf('c2');
const no = { ...sig(['a1', 'c3']), ...sig(['c1'], -1) };
assert.ok(rank(sig(['a1', 'c3'])) >= 0 && (rank(no) < 0 || rank(no) > rank(sig(['a1', 'c3']))));
// Old saves weigh less than new ones.
const old = ids({ ...sig(['a1', 'a3'], 1, now - 900 * 864e5), ...sig(['c1', 'c3']) });
const first = l => { const i = old.findIndex(id => id[0] === l); return i < 0 ? 99 : i; };
assert.ok(first('c') < first('a'), old.join());
// The portrait leads with the main theme.
assert.strictEqual(Taste.portrait(Object.values(sig(['a1', 'a3', 'a5', 'c1'])).map(s => ({ f: s.f, w: s.k })))[0].key, 'astro');
console.log('ok');
