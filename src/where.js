/* Where and when: the real time (from our web server, not the computer clock), the country and time zone of the
   internet connection, and a VPN check: if the connection's country/time zone does not match the computer's, it is a VPN. */
let off = 0, geo = null, ready = null;
const offsetOf = tz => { try { const d = new Date(); const a = new Date(d.toLocaleString('en-US', { timeZone: tz })), b = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' })); return Math.round((a - b) / 60000); } catch (e) { return null; } };
/* VPN = the connection comes from a hosting / VPN network (data centres), not from a home, office or mobile provider.
   The computer's time zone is NOT used: many computers are set to the wrong zone. */
const VPN_NET = /\b(vpn|proxy|tor\b|hosting|host(ed)?\b|server|cloud|data ?cent(er|re)|datacamp|m247|digitalocean|linode|akamai|vultr|choopa|ovh|hetzner|leaseweb|contabo|amazon|aws|google cloud|google llc|microsoft|azure|oracle|alibaba|tencent|cloudflare|fastly|zscaler|nord|express ?vpn|surfshark|proton|mullvad|private internet|ipvanish|cyberghost|hide\.?me|windscribe|tunnelbear|psychz|quadranet|colocrossing|hostinger|ionos|scaleway|packethub|clouvider|g-core|gcore|cdn77|datapacket|zenlayer|tzulo|performive|frantech|buyvm|sharktech|serverion|hostroyale|creanova|xtom|ipxo|tefincom|private layer|world ?stream|i3d|ovpn|strong technology|31173|kaopu)/i;
async function ipInfo() {
  let g = null;
  try { const j = await (await fetch('https://api.ipapi.is/', { cache: 'no-store' })).json(); if (j && (j.country || j.location)) g = { ip: j.ip, country: j.country || j.location?.country, city: j.city || j.location?.city, tz: (typeof j.timezone === 'string' ? j.timezone : j.location?.timezone) || '', net: [j.company?.name || j.company, j.asn?.org || j.asn].filter(x => typeof x === 'string').join(' · '),
    vpnFlag: !!(j.is_vpn || j.is_tor || j.is_datacenter || j.is_proxy && !j.is_mobile) }; } catch (e) { }
  if (!g || !g.net) { try { const j = await (await fetch('https://ipwho.is/', { cache: 'no-store' })).json(); if (j && j.success !== false) { const net = [j.connection?.isp, j.connection?.org].filter(Boolean).join(' · '); g = { ...(g || {}), ip: j.ip, country: g?.country || j.country, city: g?.city || j.city, tz: g?.tz || j.timezone?.id || '', net: g?.net || net, vpnFlag: !!(g?.vpnFlag || j.security?.vpn || j.security?.tor || j.security?.hosting) }; } } catch (e) { } }
  if (g) g.vpn = !!(g.vpnFlag || VPN_NET.test(g.net || ''));
  return g; }
export function geoInit() { if (ready) return ready; ready = (async () => {
  try { const r = await fetch(location.origin + '/?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' }); const d = Date.parse(r.headers.get('date')); if (d) off = d - Date.now(); } catch (e) { }
  try { const c = JSON.parse(sessionStorage.getItem('lc_geo2') || 'null'); if (c && Date.now() - c.t < 20 * 60000) geo = c.g; } catch (e) { }
  if (!geo) { geo = await ipInfo(); try { sessionStorage.setItem('lc_geo2', JSON.stringify({ t: Date.now(), g: geo })); } catch (e) { } }
  if (geo) geo.deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return geo; })(); return ready; }
export const nowTrue = () => new Date(Date.now() + off);
export const geoInfo = () => geo;
export const myTz = () => geo?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
export const hmIn = (d, tz = myTz()) => { try { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(d); } catch (e) { return d.toTimeString().slice(0, 5); } };
export const dayIn = (d, tz = myTz()) => { try { return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } };
