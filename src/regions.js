/* Sri Lanka regions: an area belongs to one region, so "South coast – all areas" shows every hotel from Kalutara to Tangalle */
export const REGIONS = {
  'Sri Lanka': [
    ['West coast', ['colombo', 'negombo', 'airport', 'kotugoda', 'wadduwa', 'mount lavinia', 'katunayake']],
    ['South coast', ['kalutara', 'beruwala', 'bentota', 'induruwa', 'kosgoda', 'balapitiya', 'ahungalla', 'hikkaduwa', 'boossa', 'gintota', 'galle', 'habaraduwa', 'talpe', 'unawatuna', 'koggala', 'ahangama', 'weligama', 'mirissa', 'matara', 'dickwella', 'tangalle', 'hambantota']],
    ['East coast', ['trincomalee', 'nilaveli', 'uppuveli', 'passikudah', 'pasikudah', 'kalkudah', 'batticaloa', 'arugam', 'pottuvil']],
    ['Sigiriya (incl. Dambulla, Habarana, Kandalama)', ['sigiriya', 'dambulla', 'habarana', 'kandalama', 'giritale', 'minneriya'], 'merge'],
    ['Polonnaruwa', ['polonnaruwa']],
    ['Hill country', ['kandy', 'nuwara eliya', 'ella', 'demodara', 'hatton', 'dickoya', 'ramboda', 'knuckles', 'haputale', 'bandarawela', 'belihuloya', 'deniyaya', 'wellawaya', 'kitulgala', 'kithulgala', 'matale']],
    ['Yala & wildlife', ['yala', 'tissamaharama', 'tissa', 'udawalawe', 'kataragama']],
    ['North (Anuradhapura, Jaffna, Wilpattu)', ['anuradhapura', 'jaffna', 'wilpattu', 'mannar']],
  ],
};
export const regionsOf = dest => REGIONS[dest] || [];
/* whole-region places for the quotation route: "South coast (all areas)" — the hotel block then lists every hotel in the region; km is counted from the hub */
export const REGION_PLACES = { 'Sri Lanka': [['West coast', 'Colombo'], ['South coast', 'Galle'], ['East coast', 'Trincomalee'], ['Hill country', 'Kandy'], ['Yala & wildlife', 'Yala'], ['North (Anuradhapura, Jaffna, Wilpattu)', 'Anuradhapura']] };
const ALL = ' (all areas)';
export const regionPlaces = (dest = 'Sri Lanka') => (REGION_PLACES[dest] || []).map(([n]) => (n.replace(/ \(.*$/, '')) + ALL);
export const isRegionPlace = p => String(p || '').endsWith(ALL);
export const placeName = p => isRegionPlace(p) ? String(p).slice(0, -ALL.length) : (p || '');
export function hubOf(p, dest = 'Sri Lanka') { if (!isRegionPlace(p)) return p; const n = placeName(p); const r = (REGION_PLACES[dest] || REGION_PLACES['Sri Lanka']).find(([x]) => x.startsWith(n)); return r ? r[1] : n; }
export function regionOf(city, dest = 'Sri Lanka') { if (isRegionPlace(city)) { const n = placeName(city); const r = regionsOf(dest).find(([x]) => x.startsWith(n)); return r ? r[0] : ''; } const c = String(city || '').toLowerCase(); if (!c) return ''; const r = regionsOf(dest).find(([, ks]) => ks.some(k => c.includes(k))); return r ? r[0] : ''; }
export const isRegion = (v, dest = 'Sri Lanka') => regionsOf(dest).some(([n]) => n.toLowerCase() === String(v || '').toLowerCase());
/* areas so close together that they count as one place: Sigiriya, Dambulla, Habarana, Kandalama… */
export function mergedRegion(area, dest = 'Sri Lanka') { const c = String(area || '').toLowerCase(); if (!c) return ''; const r = regionsOf(dest).find(([, ks, m]) => m && ks.some(k => c.includes(k))); return r ? r[0] : ''; }
