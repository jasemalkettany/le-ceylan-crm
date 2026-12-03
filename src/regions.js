/* Sri Lanka regions: an area belongs to one region, so "South coast – all areas" shows every hotel from Kalutara to Tangalle */
export const REGIONS = {
  'Sri Lanka': [
    ['West coast', ['colombo', 'negombo', 'airport', 'kotugoda', 'wadduwa', 'mount lavinia', 'katunayake']],
    ['South coast', ['kalutara', 'beruwala', 'bentota', 'induruwa', 'kosgoda', 'balapitiya', 'ahungalla', 'hikkaduwa', 'boossa', 'gintota', 'galle', 'habaraduwa', 'talpe', 'unawatuna', 'koggala', 'ahangama', 'weligama', 'mirissa', 'matara', 'dickwella', 'tangalle', 'hambantota']],
    ['East coast', ['trincomalee', 'nilaveli', 'uppuveli', 'passikudah', 'pasikudah', 'kalkudah', 'batticaloa', 'arugam', 'pottuvil']],
    ['Cultural Triangle', ['sigiriya', 'dambulla', 'habarana', 'kandalama', 'polonnaruwa', 'anuradhapura', 'giritale', 'minneriya']],
    ['Hill country', ['kandy', 'nuwara eliya', 'ella', 'demodara', 'hatton', 'dickoya', 'ramboda', 'knuckles', 'haputale', 'bandarawela', 'belihuloya', 'deniyaya', 'wellawaya', 'kitulgala', 'kithulgala', 'matale']],
    ['Yala & wildlife', ['yala', 'tissamaharama', 'tissa', 'udawalawe', 'kataragama']],
    ['North', ['jaffna', 'wilpattu', 'mannar']],
  ],
};
export const regionsOf = dest => REGIONS[dest] || [];
export function regionOf(city, dest = 'Sri Lanka') { const c = String(city || '').toLowerCase(); if (!c) return ''; const r = regionsOf(dest).find(([, ks]) => ks.some(k => c.includes(k))); return r ? r[0] : ''; }
export const isRegion = (v, dest = 'Sri Lanka') => regionsOf(dest).some(([n]) => n.toLowerCase() === String(v || '').toLowerCase());
