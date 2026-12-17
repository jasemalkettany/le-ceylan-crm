/* Package photos: real photos of the places each package stays in (from our hotel media on agents.leceylan.ae),
   chosen by the overnight places and the theme of the trip, so every card and gallery looks like the trip. */
const M = 'https://agents.leceylan.ae/media/h/';
const P = (...a) => a.map(x => M + x + '.jpg');
const PLACES = [
  [/kandy/i, P('jetwing-kandy-gallery/1', 'amba-yaalu/1', 'jetwing-kandy-gallery/4', 'jetwing-kandy-gallery/3')],
  [/nuwara|hatton|dickoya|tea/i, P('ceylon-tea-trails/1', 'tea-experience-factory/1', 'jetwing-st-andrews/1', 'ceylon-tea-trails/2', 'scottish-planter/1')],
  [/ella/i, P('ella-flower-garden-resort/1', 'hide-ella-hotel-resort/1', 'camellia-hills/1', 'hide-ella-hotel-resort/2')],
  [/sigiriya|habarana|dambulla|cultural/i, P('jetwing-vil-uyana/1', 'jetwing-lake/2', 'the-paradise-dambulla/1', 'ayurvie-sigiriya/1', 'jetwing-vil-uyana/2', 'jetwing-kaduruketha/1')],
  [/yala|tissa|udawalawe|wildlife|safari/i, P('jetwing-yala/2', 'wild-coast-tented-lodge/2', 'waraka-udawalawe/1', 'jetwing-yala/1')],
  [/mirissa|weligama|tangalle|south coast/i, P('cape-weligama/2', 'deewara-tangalle/1', 'cape-weligama/3', 'parangi-weligama/1')],
  [/galle|unawatuna/i, P('fort-bazaar/1', 'jetwing-lighthouse/3', 'jetwing-lighthouse/4')],
  [/bentota|beruwala|kalutara|negombo|beach/i, P('jetwing-beach/1', 'jetwing-lighthouse/4', 'jetwing-beach/2', 'kahanda-kanda-kk-collection/1')],
  [/kithulgala|knuckles|adventure/i, P('wild-glamping-knuckles/1', 'lunuganga/1', 'hide-ella-hotel-resort/2')],
  [/colombo/i, P('jetwing-lighthouse/3', 'jetwing-beach/2')],
  [/ubud/i, P('hanging-gardens-of-bali/1', 'the-scape-valley-villas/2', 'bambootel-sawah-view/1', 'aksari-resort-ini-vie/1', 'amora-ubud/3', 'suara-alam-ini-vie/1')],
  [/gili|lombok/i, P('natya-gili/1', 'jambuluwuk-gili/1', 'jambuluwuk-gili/2')],
  [/nusa|penida|lembongan/i, P('samuh-sunset/2', 'samuh-sunset/1')],
  [/labuan|komodo|flores/i, P('natya-gili/1', 'samuh-sunset/2')],
  [/bali|canggu|seminyak|kuta|sanur|nusa dua|jimbaran|uluwatu|tanah lot/i, P('natya-tanah-lot/1', 'kayaam-wellness/3', 'cabana-kedungu/1', 'kayaam-wellness/2', 'samuh-sunset/2')],
];
/* a theme from the title decides the first (cover) photo */
const THEMES = [
  [/honeymoon|romance/i, P('deewara-tangalle/1', 'tejaprana/3', 'amora-ubud/1')],
  [/wildlife|safari/i, P('jetwing-yala/2', 'wild-coast-tented-lodge/2')],
  [/family/i, P('jetwing-lighthouse/3', 'kayaam-wellness/2')],
  [/adventure/i, P('wild-glamping-knuckles/1', 'hide-ella-hotel-resort/1')],
  [/tea|hill/i, P('ceylon-tea-trails/1', 'tea-experience-factory/1')],
  [/culture|cultural|heritage|highlights/i, P('jetwing-vil-uyana/1', 'jetwing-lake/2')],
  [/beach|galle/i, P('cape-weligama/2', 'jetwing-beach/1')],
];
const OURS = ['Sri Lanka', 'Indonesia', 'Bali'];
const hash = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
/* stock photos picked automatically earlier (Wikimedia): replaced. Photos the team uploaded are kept. */
const stock = p => /wikimedia\.org|wikipedia\.org/i.test(String(p || ''));
/* photos for a package or offer: our curated ones for Sri Lanka and Bali, otherwise what the package has */
export function pkgPhotos(o) {
  const given = [...(o.photos || []), ...(o.program || []).flatMap(d => d.photos || [])];
  if (!OURS.includes(o.destination) || given.some(p => !stock(p)) || o.photosFixed) return given;
  const h = hash(o.id || o.title); const out = [];
  const add = p => { if (p && !out.includes(p)) out.push(p); };
  const th = THEMES.find(([re]) => re.test(o.title || '')); if (th) add(th[1][h % th[1].length]);
  const stops = (o.program || []).map(d => d.overnight).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i);
  const text = [o.title, o.route, o.summary].join(' ');
  const places = stops.length ? stops : [text];
  for (let round = 0; out.length < 6 && round < 3; round++) for (const s of places) { const m = PLACES.find(([re]) => re.test(s)); if (m) add(m[1][(h + round) % m[1].length]); }
  if (out.length < 3) for (const [re, list] of PLACES) if (re.test(text)) list.forEach(add);
  return out.length ? out.slice(0, 6) : given;
}
export const pkgCover = o => pkgPhotos(o)[0] || '';
/* day by day: a stock photo on a day becomes a photo of the place the guests sleep that night */
export function fixDays(o) {
  const prog = o.program || []; if (!OURS.includes(o.destination)) return prog; const h = hash(o.id || o.title);
  return prog.map((d, n) => { const ph = d.photos || []; if (ph.length && !ph.every(stock)) return d;
    const m = PLACES.find(([re]) => re.test(d.overnight || d.title || '')); return m ? { ...d, photos: [m[1][(h + n) % m[1].length]] } : { ...d, photos: ph.filter(p => !stock(p)) }; });
}
/* a hotel with no photo keeps a clean "photos on request" tile (never another hotel's photo);
   a hotel with no description gets one plain line built only from what we know */
export function placePhoto(text, seed = '') { const m = PLACES.find(([re]) => re.test(String(text || ''))); return m ? m[1][hash(seed) % m[1].length] : ''; }
export function fillHotel(h) { if (!h) return h; let out = h;
  if (!String(h.description || '').trim()) { const where = [h.area, h.city].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ') || h.destination; out = { ...out, description: `${h.name} is ${num(h.stars) ? `a ${num(h.stars)}-star ${h.destination === 'Maldives' ? 'resort' : 'hotel'}` : `a ${h.destination === 'Maldives' ? 'resort' : 'hotel'}`} in ${where}${h.destination && where !== h.destination ? ', ' + h.destination : ''}. Ask us for room photos, facilities and the best rate for your dates.` }; }
  return out; }
const num = v => +v || 0;
