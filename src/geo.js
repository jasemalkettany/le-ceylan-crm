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
new MutationObserver(() => scan()).observe(document.documentElement, { childList: true, subtree: true });
