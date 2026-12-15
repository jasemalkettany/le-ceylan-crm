/* Offer popup in the agent portal: shown once each time an agent signs in, with every published offer marked "popup".
   An offer's card text and prices live on the offer itself (popName, popTitle, popSub, popPoints, popPrices, popPer, popNote, popExtras, popCover, popTag, popDates, popUntil, popOrder).
   Prices show in the agent's currency when the offer has a price for it, otherwise in USD or the offer's own currency. */
import { S, esc, num, today, curLabel, isStaff } from './core.js';
import { agentCur } from './agentx.js';

const SEEN = 'lc_fp_seen';
const hideKey = () => 'lc_fp_hide_' + (S.user?.uid || '') + '_' + popOffers().map(o => o.id).sort().join('.');
const money = (v, c) => (curLabel(c) + ' ' + Math.round(num(v)).toLocaleString('en-US')).trim();

export const popOffers = () => S.offers.filter(o => o.published && o.popup && (!o.popUntil || o.popUntil >= today()) && (!o.validTo || o.validTo >= today()))
  .sort((a, b) => num(a.popOrder) - num(b.popOrder));

function priceFor(o, cur) {
  const p = o.popPrices || {};
  if (num(p[cur])) return [p[cur], cur];
  if (num(p.USD)) return [p.USD, 'USD'];
  return [o.priceFrom, o.currency || 'USD'];
}
function extrasFor(o, cur) {
  const x = o.popExtras || []; if (!x.length) return '';
  const c = x.every(e => num((e.prices || {})[cur])) ? cur : 'USD';
  return esc(o.popExtrasLabel || 'Extra') + ': ' + x.map(e => `${esc(e.label)} <b>${esc(money(e.prices[c], c))}</b>`).join(' · ');
}

function css() {
  if (document.getElementById('fpCss')) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;1,400&family=Tajawal:wght@400;500;700&family=Jost:wght@400;500;600&display=swap'; document.head.appendChild(l);
  const s = document.createElement('style'); s.id = 'fpCss';
  s.textContent = `
#fpOv{position:fixed;inset:0;z-index:9999;background:rgba(10,20,28,.62);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:18px;overflow:auto;font-family:CurSym,Jost,Inter,Tajawal,sans-serif}
#fpOv [dir=rtl]{font-family:Tajawal,'Noto Sans Arabic',Tahoma,sans-serif;font-weight:400}
#fpOv .m{width:100%;max-width:1120px;background:#faf6ef;border-radius:22px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.4);margin:auto}
#fpOv .hd{background:#c8102e;color:#fff;padding:16px 64px 16px 28px;display:flex;align-items:center;gap:16px;flex-wrap:wrap;position:relative}
#fpOv .hd h2{font:italic 400 32px CurSym,'Playfair Display',Georgia,serif;margin:0;color:#fff}
#fpOv .hd .ln{width:1px;height:28px;background:rgba(255,255,255,.5)}
#fpOv .hd p{font:500 15px CurSym,Jost,sans-serif;margin:0;opacity:.95}
#fpOv .x{position:absolute;right:16px;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.2);color:#fff;font:400 22px/1 CurSym,Jost,sans-serif;cursor:pointer}
#fpOv .stripe{height:4px;background:linear-gradient(90deg,#c8102e 0 50%,#1f5130 50%)}
#fpOv .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;padding:22px 24px 6px}
#fpOv .cd{background:#fff;border-radius:16px;overflow:hidden;border:1px solid #ece4d6;display:flex;flex-direction:column}
#fpOv .cv{height:236px;background:#2b3a44 center/cover no-repeat;position:relative;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:20px}
#fpOv .cv .dt{position:absolute;top:14px;right:16px;font:500 11px CurSym,Jost,sans-serif;letter-spacing:2px;text-shadow:0 1px 6px rgba(0,0,0,.5)}
#fpOv .cv .tg{position:absolute;top:12px;left:14px;background:#d9a441;color:#2a1d05;font:600 12px CurSym,Jost,sans-serif;letter-spacing:1px;padding:4px 10px;border-radius:20px}
#fpOv .cv .pl{background:#c8102e;border-radius:30px;padding:3px 18px;font:italic 400 19px CurSym,'Playfair Display',Georgia,serif;margin-bottom:2px}
#fpOv .cv .pl{display:flex;align-items:center;gap:10px}
#fpOv .cv .pl .sep{width:1px;height:16px;background:rgba(255,255,255,.55)}
#fpOv .cv .pl .ar,#fpOv .cv .na{font-family:Tajawal,'Noto Sans Arabic',Tahoma,sans-serif;font-style:normal;font-weight:500}
#fpOv .cv .pl .ar{font-size:15px}
#fpOv .cv .nm{font:700 58px/1.05 CurSym,'Playfair Display',Georgia,serif;text-shadow:0 2px 14px rgba(0,0,0,.45);text-align:center;padding:0 10px}
#fpOv .cv .na{font-size:26px;line-height:1.2;text-shadow:0 2px 10px rgba(0,0,0,.5);margin-top:-2px}
#fpOv .bd{padding:16px 18px 18px;display:flex;flex-direction:column;flex:1}
#fpOv .bd h3{font:700 19px/1.25 CurSym,'Playfair Display',Georgia,serif;color:#1c1c1c;margin:0}
#fpOv .sub{font:400 13px CurSym,Jost,sans-serif;color:#6b6457;margin-top:4px}
#fpOv ul{list-style:none;padding:0;margin:12px 0 10px}
#fpOv li{display:flex;gap:8px;align-items:center;font:400 14px CurSym,Jost,sans-serif;color:#333;margin:5px 0}
#fpOv li i{flex:0 0 15px;height:15px;border-radius:50%;background:#e9f1ea;position:relative}
#fpOv li i:after{content:'';position:absolute;left:5px;top:3px;width:3px;height:6px;border:solid #1f5130;border-width:0 2px 2px 0;transform:rotate(45deg)}
#fpOv .pr{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 8px;border-top:1px dashed #e3d9c6;padding-top:12px;margin-top:auto}
#fpOv .pr small{font:600 10px CurSym,Jost,sans-serif;letter-spacing:1.5px;color:#c8102e}
#fpOv .pr b{font:700 28px CurSym,'Playfair Display',Georgia,serif;color:#c8102e}
#fpOv .pr em{font:400 12.5px CurSym,Jost,sans-serif;color:#6b6457;font-style:normal}
#fpOv .nt{font:400 12px CurSym,Jost,sans-serif;color:#8a8170;margin-top:4px}
#fpOv .fbt{display:flex;gap:8px;margin-top:14px}
#fpOv .fbt a{flex:1;display:block;height:auto;line-height:1.3;text-align:center;padding:10px 0;border-radius:10px;font:600 14px CurSym,Jost,sans-serif;text-decoration:none}
#fpOv .b1{background:#1f5130;color:#fff}
#fpOv .b2{border:1.5px solid #1f5130;color:#1f5130;flex:0 0 96px!important}
#fpOv .ft{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 28px 18px;font:400 13px CurSym,Jost,sans-serif;color:#6b6457}
#fpOv .ft button{background:none;border:0;padding:0;color:#6b6457;text-decoration:underline;font:inherit;cursor:pointer}
@media (max-width:640px){#fpOv{padding:8px;align-items:flex-start}#fpOv .hd h2{font-size:26px}#fpOv .hd .ln{display:none}#fpOv .cv{height:180px}#fpOv .cv .nm{font-size:44px}#fpOv .g{padding:14px}}`;
  document.head.appendChild(s);
}

function card(o, cur) {
  const [p, c] = priceFor(o, cur); const ex = extrasFor(o, cur);
  const cover = o.popCover || (o.photos || []).find(x => /^https:\/\//.test(x)) || '';
  return `<div class="cd"><div class="cv" style="background-image:linear-gradient(180deg,rgba(0,0,0,.18),rgba(0,0,0,0) 40%,rgba(0,0,0,.5))${cover ? `,url('${esc(cover)}')` : ''}">${o.popDates ? `<span class="dt">${esc(o.popDates)}</span>` : ''}${o.popTag ? `<span class="tg">${esc(o.popTag)}</span>` : ''}<span class="pl">${esc(o.popBadge || 'Festive Holidays')}${o.popBadgeAr !== '' ? `<span class="sep"></span><span class="ar" dir="rtl" lang="ar">${esc(o.popBadgeAr || 'عطلات الاعياد')}</span>` : ''}</span><span class="nm">${esc(o.popName || o.destination || '')}</span>${o.popNameAr ? `<span class="na" dir="rtl">${esc(o.popNameAr)}</span>` : ''}</div>
  <div class="bd"><h3>${esc(o.popTitle || o.title)}</h3>${o.popSub ? `<div class="sub">${esc(o.popSub)}</div>` : ''}<ul>${(o.popPoints || []).map(t => `<li><i></i><span>${esc(t)}</span></li>`).join('')}</ul>
  ${num(p) ? `<div class="pr"><small>FROM</small><b>${esc(money(p, c))}</b><em>${esc(o.popPer || '')}</em></div>` : ''}${ex ? `<div class="nt">${ex}</div>` : ''}${o.popNote ? `<div class="nt">${esc(o.popNote)}</div>` : ''}
  <div class="fbt"><a class="b1" href="#/request/new?offer=${encodeURIComponent(o.id)}" data-fp="go">Request this offer</a><a class="b2" href="#/offer/${encodeURIComponent(o.id)}" data-fp="go">Details</a></div></div></div>`;
}

export function festPop() {
  try {
    if (!S.me || isStaff() || document.getElementById('fpOv')) return;
    if (sessionStorage.getItem(SEEN)) return;
    const list = popOffers(); if (!list.length) return;
    if (localStorage.getItem(hideKey())) return;
    sessionStorage.setItem(SEEN, '1');
    css();
    const cur = agentCur() || 'USD';
    const head = S.settings?.portal?.popupTitle || list[0].popHeader || 'Festive Holidays';
    const sub = S.settings?.portal?.popupSub || list[0].popHeaderSub || 'Special partner offers';
    const ov = document.createElement('div'); ov.id = 'fpOv';
    ov.innerHTML = `<div class="m" role="dialog" aria-modal="true" aria-label="${esc(head)}"><div class="hd"><h2>${esc(head)}</h2><span class="ln"></span><p>${esc(sub)}</p><button class="x" data-fp="x" aria-label="Close">×</button></div><div class="stripe"></div>
      <div class="g">${list.map(o => card(o, cur)).join('')}</div>
      <div class="ft"><button data-fp="hide">Don't show this again</button><span>Rates subject to availability</span></div></div>`;
    const close = () => { ov.remove(); document.removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    ov.addEventListener('click', e => {
      const a = e.target.closest('[data-fp]');
      if (!a) { if (e.target === ov) close(); return; }
      if (a.dataset.fp === 'hide') { try { localStorage.setItem(hideKey(), '1'); } catch (x) { } }
      close();
    });
    document.addEventListener('keydown', esc_);
    document.body.appendChild(ov);
  } catch (e) { console.warn('offer popup', e); }
}
