// Route maps (Leaflet + OpenStreetMap, no key needed) and Google Maps hotel previews.
// Any element <div class="rtmap" data-route="Airport|Colombo|Kandy" data-country="Sri Lanka"> is drawn automatically.
const SL = { Airport: [7.1808, 79.8841], Colombo: [6.9271, 79.8612], Negombo: [7.2083, 79.8358], Kandy: [7.2906, 80.6337], Dambulla: [7.8731, 80.6511], Sigiriya: [7.957, 80.7603], Habarana: [8.035, 80.749], Polonnaruwa: [7.9403, 81.0188], Anuradhapura: [8.3114, 80.4037], Trincomalee: [8.5874, 81.2152], Nilaveli: [8.69, 81.19], Pasikudah: [7.929, 81.561], Kalkudah: [7.92, 81.56], 'Nuwara Eliya': [6.9497, 80.7891], Hatton: [6.8916, 80.5955], 'Dickoya / Hatton': [6.88, 80.6], 'Hatton / Dickoya': [6.88, 80.6], Ella: [6.8667, 81.0466], Bandarawela: [6.829, 80.987], Kithulgala: [6.989, 80.417], Yala: [6.3725, 81.5185], Tissamaharama: [6.2783, 81.287], 'Yala / Tissamaharama': [6.30, 81.40], Udawalawe: [6.474, 80.889], Tangalle: [6.0243, 80.7941], Dickwella: [5.966, 80.697], Mirissa: [5.9483, 80.4716], Weligama: [5.975, 80.429], 'Mirissa / Weligama': [5.96, 80.45], 'Mirissa / Tangalle': [5.99, 80.63], Galle: [6.0329, 80.2168], Unawatuna: [6.01, 80.249], Koggala: [5.993, 80.322], Hikkaduwa: [6.1395, 80.1063], Bentota: [6.4258, 79.995], Balapitiya: [6.269, 80.037], Kalutara: [6.5854, 79.9607], Jaffna: [9.6615, 80.0255], Knuckles: [7.40, 80.80], Kandalama: [7.88, 80.70], Wilpattu: [8.456, 80.013], Matale: [7.4675, 80.6234], Pinnawala: [7.3, 80.385], 'Sigiriya / Habarana': [7.99, 80.75] };
const ID = { Airport: [-8.7482, 115.167], 'Bali (beach area)': [-8.70, 115.17], Bali: [-8.4095, 115.1889], Ubud: [-8.5069, 115.2625], Seminyak: [-8.6913, 115.1682], Kuta: [-8.718, 115.169], 'Nusa Dua': [-8.8008, 115.2317], Jimbaran: [-8.79, 115.16], Uluwatu: [-8.8291, 115.0849], Sanur: [-8.69, 115.262], Canggu: [-8.6478, 115.1385], 'Gili Trawangan': [-8.351, 116.038], 'Nusa Penida': [-8.7275, 115.5444], 'Labuan Bajo': [-8.4964, 119.8877], Yogyakarta: [-7.7956, 110.3695], Jakarta: [-6.2088, 106.8456], Puncak: [-6.70, 106.99], Bandung: [-6.9175, 107.6191], Lombok: [-8.65, 116.32], Amed: [-8.348, 115.645], Munduk: [-8.266, 115.062], Kintamani: [-8.241, 115.355], Sidemen: [-8.48, 115.45], Karangasem: [-8.45, 115.6] };
export function coordOf(place, country) {
  const t = /indonesia|bali/i.test(country || '') ? ID : SL; const p = String(place || '').trim();
  return t[p] || t[p.split(' / ')[0]] || Object.entries(t).find(([k]) => k.toLowerCase() === p.toLowerCase())?.[1] || null;
}
export const mapDiv = (places, country, h = 320) => { const pts = places.filter(Boolean); return pts.length >= 1 ? `<div class="rtmap" style="height:${h}px" data-route="${pts.map(x => String(x).replace(/"/g, '')).join('|')}" data-country="${String(country || '').replace(/"/g, '')}"></div>` : ''; };
export const gmapFrame = (q, h = 240) => q ? `<iframe class="gmap" style="height:${h}px" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed"></iframe><a class="note" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}">Open in Google Maps ↗</a>` : '';

let leaflet = null;
function loadLeaflet() {
  if (leaflet) return leaflet;
  leaflet = new Promise((ok, bad) => { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = () => ok(window.L); s.onerror = bad; document.head.appendChild(s); });
  return leaflet;
}
async function draw(el) {
  el.dataset.done = '1'; const country = el.dataset.country || ''; const names = (el.dataset.route || '').split('|');
  const pts = names.map(n => [n, coordOf(n, country)]).filter(([, c]) => c); if (!pts.length) { el.innerHTML = '<p class="note" style="padding:12px">Map not available for these places yet.</p>'; return; }
  let L; try { L = await loadLeaflet(); } catch (e) { el.innerHTML = '<p class="note" style="padding:12px">Map could not load.</p>'; return; }
  const m = L.map(el, { scrollWheelZoom: false, attributionControl: true }); L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(m);
  const seen = new Map(); pts.forEach(([n, c], i) => { const k = c.join(','); if (seen.has(k)) { seen.get(k).push(i + 1); return; } seen.set(k, [i + 1]); });
  [...seen.entries()].forEach(([k, days]) => { const c = k.split(',').map(Number); const n = pts.find(([, x]) => x.join(',') === k)[0];
    L.marker(c, { icon: L.divIcon({ className: 'rtpin', html: `<span>${days[0]}</span>`, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(m).bindTooltip(`${n}`); });
  const line = pts.map(([, c]) => c); if (line.length > 1) L.polyline(line, { color: '#3C79A9', weight: 3, opacity: .85, dashArray: '6 6' }).addTo(m);
  m.fitBounds(L.latLngBounds(line).pad(0.25), { maxZoom: 10 });
}
const scan = () => document.querySelectorAll('.rtmap:not([data-done])').forEach(el => draw(el));
if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") new MutationObserver(() => scan()).observe(document.documentElement, { childList: true, subtree: true });

/* ---------- printable route map: island outline, the route in order, numbered stops (pure SVG, prints in any PDF) ---------- */
const OUT_SL = [[9.83, 80.21], [9.66, 80.02], [9.36, 79.92], [9.0, 79.9], [8.55, 79.86], [8.03, 79.83], [7.57, 79.79], [7.2, 79.83], [6.93, 79.84], [6.58, 79.95], [6.42, 79.99], [6.12, 80.1], [6.03, 80.21], [5.95, 80.45], [5.92, 80.59], [6.02, 80.79], [6.12, 81.12], [6.37, 81.52], [6.6, 81.7], [6.87, 81.84], [7.41, 81.83], [7.72, 81.7], [7.93, 81.57], [8.25, 81.4], [8.58, 81.23], [8.7, 81.2], [9.0, 81.0], [9.27, 80.82], [9.55, 80.5], [9.83, 80.21]];
const OUT_BALI = [[-8.17, 114.44], [-8.1, 114.6], [-8.15, 115.02], [-8.1, 115.09], [-8.15, 115.3], [-8.28, 115.59], [-8.34, 115.66], [-8.43, 115.71], [-8.53, 115.51], [-8.6, 115.4], [-8.69, 115.26], [-8.8, 115.23], [-8.85, 115.15], [-8.83, 115.09], [-8.77, 115.17], [-8.72, 115.17], [-8.65, 115.13], [-8.62, 115.09], [-8.5, 114.95], [-8.41, 114.81], [-8.29, 114.55], [-8.17, 114.44]];
export function routeSvg(places, country, color = '#3F7BAB', w = 620, h = 420) {
  const isId = /indonesia|bali/i.test(country || ''); const stops = []; (places || []).filter(Boolean).forEach(p => { const c = coordOf(p, country); if (c && !(stops.length && stops[stops.length - 1].p === p)) stops.push({ p, c }); });
  if (stops.length < 2) return '';
  const inBali = stops.every(s => s.c[0] < -8.0 && s.c[0] > -8.9 && s.c[1] > 114.4 && s.c[1] < 115.8);
  const out = isId ? (inBali ? OUT_BALI : null) : OUT_SL;
  const pts = [...(out || []), ...stops.map(s => s.c)]; let la0 = Math.min(...pts.map(p => p[0])), la1 = Math.max(...pts.map(p => p[0])), lo0 = Math.min(...pts.map(p => p[1])), lo1 = Math.max(...pts.map(p => p[1]));
  const padLa = (la1 - la0) * 0.08 || 0.2, padLo = (lo1 - lo0) * 0.25 || 0.2; la0 -= padLa; la1 += padLa; lo0 -= padLo; lo1 += padLo;
  const k = Math.min(w / (lo1 - lo0), h / ((la1 - la0) * 1.0)); const ox = (w - (lo1 - lo0) * k) / 2, oy = (h - (la1 - la0) * k) / 2;
  const X = lo => ox + (lo - lo0) * k, Y = la => oy + (la1 - la) * k;
  const shape = out ? `<path d="M${out.map(p => X(p[1]).toFixed(1) + ',' + Y(p[0]).toFixed(1)).join('L')}Z" fill="#EAF1EC" stroke="#9DB7A5" stroke-width="1.5"/>` : '';
  const line = `<polyline points="${stops.map(s => X(s.c[1]).toFixed(1) + ',' + Y(s.c[0]).toFixed(1)).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4" stroke-linecap="round"/>`;
  const placed = [], drawn = new Map(), hit = (a) => placed.some(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
  let dots = '';
  stops.forEach((s, i) => { const x = X(s.c[1]), y = Y(s.c[0]); const nm = String(s.p).replace(/[<&]/g, '');
    if (drawn.has(s.p)) { drawn.get(s.p).nums.push(i + 1); return; } drawn.set(s.p, { x, y, nm, nums: [i + 1] }); });
  for (const d of drawn.values()) { placed.push({ x: d.x - 11, y: d.y - 11, w: 22, h: 22 }); }
  for (const d of drawn.values()) { const label = d.nm; const tw = label.length * 6.8 + 6;
    const tries = [[14, 4, 'start'], [-14, 4, 'end'], [14, 18, 'start'], [-14, 18, 'end'], [14, -10, 'start'], [-14, -10, 'end']];
    let pick = tries[0]; for (const t of tries) { const bx = t[2] === 'start' ? d.x + t[0] : d.x + t[0] - tw; const box = { x: bx, y: d.y + t[1] - 11, w: tw, h: 14 }; if (!hit(box) && bx > 2 && bx + tw < w - 2) { pick = t; placed.push(box); break; } }
    const num = d.nums.join(' · ');
    dots += `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.nums.length > 1 ? 13 : 10}" fill="${color}" stroke="#fff" stroke-width="2"/><text x="${d.x.toFixed(1)}" y="${(d.y + 4).toFixed(1)}" text-anchor="middle" font-size="${d.nums.length > 1 ? 8 : 10}" font-weight="700" fill="#fff" font-family="Arial">${num}</text><text x="${(d.x + pick[0]).toFixed(1)}" y="${(d.y + pick[1]).toFixed(1)}" text-anchor="${pick[2]}" font-size="12" font-weight="600" fill="#2B3B52" font-family="Arial" paint-order="stroke" stroke="#fff" stroke-width="3">${label}</text>`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;display:block;margin:auto;background:#F7FAFD;border:1px solid #E1E9F1;border-radius:10px">${shape}${line}${dots}</svg>`;
}
/* approximate drive time from km: hill country is slow, the southern expressway fast */
export function driveTime(from, to, km) {
  km = Number(km) || 0; if (!km) return ''; const hill = /nuwara eliya|ella|hatton|kithulgala|haputale|bandarawela|horton|kandy/i.test(from + ' ' + to), coast = /^(airport|negombo|colombo|kalutara|bentota|ahungalla|hikkaduwa|galle|unawatuna|weligama|mirissa|tangalle|koggala)$/i;
  const sp = hill ? 32 : coast.test(String(from).trim()) && coast.test(String(to).trim()) ? 60 : 42; const m = Math.max(15, Math.round(km / sp * 60 / 30) * 30);
  const hrs = m / 60; const txt = m < 60 ? `${m} minutes` : `${Math.floor(hrs)}${hrs % 1 ? '½' : ''} hour${hrs > 1 ? 's' : ''}`;
  return `about ${km} km · approx. ${txt}`;
}
