/* Where and when: the real time (from our web server, not the computer clock), the country and time zone of the
   internet connection, and a VPN check: if the connection's country/time zone does not match the computer's, it is a VPN. */
let off = 0, geo = null, ready = null;
const offsetOf = tz => { try { const d = new Date(); const a = new Date(d.toLocaleString('en-US', { timeZone: tz })), b = new Date(d.toLocaleString('en-US', { timeZone: 'UTC' })); return Math.round((a - b) / 60000); } catch (e) { return null; } };
async function ipInfo() {
  for (const u of ['https://ipwho.is/', 'https://api.ipapi.is/']) { try { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) continue; const j = await r.json(); const tz = typeof j.timezone === 'string' ? j.timezone : j.timezone?.id; if (tz) return { ip: j.ip, country: j.country, city: j.city, tz, vpnFlag: !!(j.is_vpn || j.is_proxy || j.is_tor || j.security?.vpn || j.security?.proxy || j.security?.tor) }; } catch (e) { } }
  return null; }
export function geoInit() { if (ready) return ready; ready = (async () => {
  try { const r = await fetch(location.origin + '/?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' }); const d = Date.parse(r.headers.get('date')); if (d) off = d - Date.now(); } catch (e) { }
  try { const c = JSON.parse(sessionStorage.getItem('lc_geo') || 'null'); if (c && Date.now() - c.t < 20 * 60000) geo = c.g; } catch (e) { }
  if (!geo) { geo = await ipInfo(); try { sessionStorage.setItem('lc_geo', JSON.stringify({ t: Date.now(), g: geo })); } catch (e) { } }
  const dev = Intl.DateTimeFormat().resolvedOptions().timeZone; if (geo) { geo.deviceTz = dev; const a = offsetOf(geo.tz), b = offsetOf(dev); geo.vpn = geo.vpnFlag || (a != null && b != null && Math.abs(a - b) >= 60); }
  return geo; })(); return ready; }
export const nowTrue = () => new Date(Date.now() + off);
export const geoInfo = () => geo;
export const myTz = () => geo?.tz || Intl.DateTimeFormat().resolvedOptions().timeZone;
export const hmIn = (d, tz = myTz()) => { try { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(d); } catch (e) { return d.toTimeString().slice(0, 5); } };
export const dayIn = (d, tz = myTz()) => { try { return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz }).format(d); } catch (e) { return d.toISOString().slice(0, 10); } };
