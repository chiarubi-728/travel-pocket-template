import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {project} from './project.mjs';

const C = globalThis.TravelCore;
const labels = {food:'美食', gifts:'伴手禮', bookmarks:'收藏', coupons:'優惠券', lids:'寶可夢水溝蓋'};
const modes = {walking:'步行', driving:'開車', transit:'大眾運輸'};
const palettes = {default:'原版', ocean:'海洋藍', forest:'森林綠', tea:'奶茶棕', rose:'玫瑰粉'};
const read = async path => (await readFile(new URL(path, import.meta.url),'utf8')).replaceAll('\r\n','\n');
const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const info = (...values) => values.filter(Boolean).map(esc).join(' · ');
const link = (href,label,kind='') => href
  ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer"${kind ? ' data-'+kind : ''}>${esc(label)}</a>` : '';
const option = (value,text) => `<option value="${esc(value)}">${esc(text)}</option>`;

function details(x) {
  return (x.publicNote ? '<p class="public-note">'+esc(x.publicNote)+'</p>' : '') + link(x.publicUrl,'官方資訊');
}

function links(x) {
  return link(x.map || (x.mapQuery && C.mapsSearch(x.mapQuery)), '地圖','explicit-map') +
    link(x.boardingMap,'上車地圖') + link(x.arrivalMap,'下車地圖');
}

function card(x) {
  return `<article><small>${info(x.date,x.time,x.confirmation)}</small>
    <h3>${esc(x.title)}</h3>${details(x)}${links(x)}</article>`;
}

function dayBlock(day, i, destination) {
  const events = day.events.map(e => {
    const planned = e.status === 'planned';
    const title = e.title.trim();
    const meeting = e.status !== 'skipped' && e.time.trim() && !/(?:不(?:用|必)?|免|無須|無需|無)集合/.test(title)
      && /^集合(?:$|[：:\s在於地])|集合[。！!：:\s]*$/.test(title);
    const mark = {planned:'',done:'已去過',skipped:'略過'}[e.status];
    return `<li${planned ? ' data-planned' : ''}${meeting ? ' data-meet' : ''}>
      <time>${esc(e.time || '時間未定')}</time>
      <h3>${esc(e.title)}</h3><small>${info(mark,e.optional && '備選',e.confirmation)}</small>
      ${details(e)}${links(e)}${link((!e.mapQuery && e.map) || C.mapsDirections(e.mapQuery || [e.title,destination].filter(Boolean).join(' '),e.travelMode),'導航','navigation')}</li>`;
  }).join('');
  return `<section data-day="${day.date}" id="d${i}"><small>DAY ${i+1} · ${day.date} · ${modes[day.mode]}</small>
    <h2>${esc(day.title)}</h2>${details(day)}<ol>${events}</ol></section>`;
}

function routes(day) {
  const segments = skip => C.dayRouteSegments(day,skip).map(part =>
    `<article>${esc(part.labels.join(' → '))} ${link(part.url,modes[part.mode]+'路線')}</article>`).join('');
  const main = segments(false);
  const alt = day.events.some(e => e.optional && e.status !== 'skipped') ? segments(true) : '';
  return main && `<section><h2>${info(day.date,day.title)}</h2>${main}
    ${alt ? '<h3>略過備選站</h3>'+alt : ''}</section>`;
}

function guide(key, items) {
  const coupon = key === 'coupons', lid = key === 'lids';
  const fields = lid ? [['area','地區'],['characters','角色']]
    : coupon ? [['regions','地區'],['category','類別']] : [['area','地區'],['category','分類']];
  const parts = (x,field) => x[field]?.split('、').filter(Boolean) || [];
  const filters = fields.map(([field,label],i) => {
    const values = new Set(items.flatMap(x => parts(x,field)));
    if (values.size < 2) return '';
    return `<label hidden>${label} <select data-filter="f${i}">${option('','全部')}
      ${[...values].map(v => option(v,v)).join('')}</select></label>`;
  }).join('');
  const cards = items.map(x => {
    const attrs = fields.map(([field],i) => ` data-f${i}="${esc(parts(x,field).join('、'))}"`).join('');
    const extra = coupon
      ? `<p>${info(x.offer,x.threshold)}</p><p>${info(x.warning,x.validity,x.restrictions)}</p>${link(x.link,'查看原券')}`
      : lid ? `<p>${info(x.characters,x.address)}</p>${link(x.link,'官方介紹')}` : '';
    return `<article${attrs}><small>${info(x.area,x.category)}</small>
      <h3>${esc(x.title)}</h3>${extra}${details(x)}${links(x)}</article>`;
  }).join('');
  return (coupon ? '<p>使用前請看原券確認期限、門市與限制。</p>' : '') +
    filters + '<p hidden data-empty>沒有符合的項目</p>' + cards;
}

function content(t) {
  const blocks = new Map();
  const days = t.days.map((d,i) => `<a href="#d${i}">${d.date.slice(5)}</a>`).join('');
  const refs = (label,items) => items.length ? `<h2>${label}</h2>${items.map(card).join('')}` : '';
  blocks.set('trip',['行程',`<aside id="now" hidden></aside>${details(t)}<nav>${days}</nav>
    ${refs('航班',t.flights)}${refs('住宿',t.stays)}${t.days.map((day,i)=>dayBlock(day,i,t.destination)).join('')}`]);
  const route = t.days.map(routes).join('');
  if (route) blocks.set('routes',['路線圖',route]);
  const transport = x => x.transport || x.boardingMap || x.arrivalMap;
  const rides = [...t.flights,...t.stays.filter(transport),
    ...t.days.flatMap(d => d.events.filter(transport).map(e => ({...e,date:d.date}))),
    ...(t.pages.get('bookmarks') || []).filter(transport)];
  if (rides.length) blocks.set('transport',['交通與訂票',rides.map(card).join('')]);
  for (const [key,items] of t.pages) blocks.set(key,[labels[key],guide(key,items)]);
  const nav = [...blocks].map(([id,[label]]) => `<a href="#${id}">${label}</a>`).join('');
  const pages = [...blocks].map(([id,[label,body]]) =>
    `<section id="${id}" data-page>${id==='trip'?'':'<h2>'+label+'</h2>'}${body}</section>`).join('');
  return `<nav aria-label="主要導覽">${nav}</nav><main>${pages}</main>`;
}

export async function render(config, trip) {
  const t = await project(config, trip);
  const custom = typeof config.palette === 'object';
  const palette = custom ? 'custom' : config.palette;
  const choices = custom ? {...palettes,custom:'自訂'} : palettes;
  const options = Object.entries(choices).map(([k,v]) => option(k,v)).join('');
  const themes = (await read('../../web/assets/style.css')).match(/html\[data-pocket-palette=\w+\]\{[^}]+\}/g);
  if (themes?.length !== 4) throw Error('請檢查公版配色');
  if (custom) themes.push('html[data-pocket-palette=custom]{' +
    Object.entries(config.palette).map(([k,v]) => '--'+k+':'+v).join(';') + '}');
  const css = await read('style.css') + themes.join('\n');
  const body = content(t);
  const js = await read('browse.js') + (t.pages.size && body.includes('<select data-filter=') ? await read('filters.js') : '');
  const hash = code => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'";
  const csp = `default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; base-uri 'none'; form-action 'none'; connect-src 'none'`;
  return `<!doctype html>
<html lang="zh-Hant" data-pocket-palette="${palette}" data-start="${t.start}" data-end="${t.end}">
<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">
<title>${esc(t.title)}｜旅行口袋</title><style>${css}</style></head>
<body><header><div>TRAVEL POCKET <select aria-label="配色" id="palette" hidden>${options}</select></div>
<h1>${esc(t.title)}</h1>${esc(t.subtitle)}<p>${info(t.destination,t.start+' — '+t.end)}</p></header>
${body}<script>${js}</script></body></html>\n`;
}
