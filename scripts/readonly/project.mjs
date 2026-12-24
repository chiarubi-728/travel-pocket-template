import {readFile} from 'node:fs/promises';
import '../../web/assets/core.js';

const C = globalThis.TravelCore;
const groups = ['food','gifts','bookmarks','coupons','lids'];
const colors = ['ocean','palette-bg','gold','ocean-soft','paper','line','coral','ink','muted'];

function exact(value, keys, name) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value,k))) {
    throw Error(name + ' 欄位必須是 ' + keys.join(', '));
  }
}

export function validate(config) {
  exact(config, ['mode','palette','pages'], 'config');
  if (config.mode !== 'readonly') throw Error('只支援 readonly');
  if (!['default','ocean','forest','tea','rose'].includes(config.palette)) {
    exact(config.palette, colors, '自訂配色');
    if (Object.values(config.palette).some(v => typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v))) {
      throw Error('自訂色碼請用 #RRGGBB');
    }
  }
  exact(config.pages, groups, 'pages');
  for (const key of groups) {
    const ids = config.pages[key];
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()) ||
        new Set(ids).size !== ids.length) throw Error(key + ' 請列出不重複的字串 ID');
  }
}

// No arbitrary trip URLs, query tokens, fragments or tracking parameters.
// Retain only public Maps search targets and short Maps links.
function mapLink(raw) {
  if (!raw) return '';
  const url = new URL(C.safeURL(raw) || 'about:blank');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return '';
  if (url.hostname === 'maps.app.goo.gl' && /^\/[A-Za-z0-9]+$/.test(url.pathname)) {
    return url.origin + url.pathname;
  }
  if (/^www\.google\.(com|com\.tw|co\.jp)$/.test(url.hostname) &&
      /^\/maps\/search\/?$/.test(url.pathname) && url.searchParams.get('query')) {
    return C.mapsSearch(url.searchParams.get('query'));
  }
  if (url.hostname === 'maps.google.com' && url.pathname === '/' && url.searchParams.get('q')) {
    return C.mapsSearch(url.searchParams.get('q'));
  }
  return '';
}

const modes = ['walking','transit','driving'];
const confirmations = ['已確認','待確認','已訂位','未訂位','已訂票','未訂票','已預訂','未預訂'];
// These fields are deliberately opt-in: never promote legacy private notes or
// arbitrary links automatically. The person preparing the shareable inputs
// must separately verify that the public text and URL contain no private data.
function publicDetails(x) {
  const publicNote = x.publicNote === undefined ? '' : x.publicNote;
  if (typeof publicNote !== 'string' || publicNote.length > 10000) {
    throw Error('publicNote 必須是已確認可分享的文字');
  }
  let publicUrl = '';
  if (x.publicUrl !== undefined && x.publicUrl !== '') {
    if (typeof x.publicUrl !== 'string' || x.publicUrl.length > 2048) throw Error('publicUrl 格式不正確');
    try {
      const u = new URL(x.publicUrl);
      if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash) throw Error();
      publicUrl = u.href;
    } catch { throw Error('publicUrl 只接受已確認公開且無帳密、查詢參數或片段的 HTTPS 連結'); }
  }
  return {publicNote, publicUrl};
}
function place(x) {
  if (/https?:\/\//i.test(x.mapQuery || '')) throw Error('mapQuery 請填公開地名或地址，請勿貼網址');
  return {
    title:x.title, mapQuery:(x.mapQuery || '').trim(), ...publicDetails(x),
    confirmation:confirmations.includes(x.confirmation) ? x.confirmation : '',
    boardingMap:mapLink(x.boardingMap), arrivalMap:mapLink(x.arrivalMap),
    map:mapLink(x.url), transport:x.transport === true
  };
}
const reference = x => ({...place(x), date:x.date || '', time:x.time || ''});
function guide(x) {
  return {...place(x), area:x.area || '', category:typeof x.category === 'string' ? x.category : ''};
}

function select(items, ids, key) {
  const byId = new Map(items.map(item => [item.id, item]));
  if (byId.size !== items.length || ids.some(id => !byId.has(id))) {
    throw Error(key + ' 資料 ID 重複或找不到指定項目');
  }
  return ids.map(id => byId.get(id));
}

// Only these fixed, checked-in public catalogs may contribute original links.
async function catalog(key, ids, start, end) {
  const coupons = key === 'coupons';
  const path = coupons ? 'coupons.json' : 'pokefuta.json';
  const {items} = JSON.parse(await readFile(new URL('../../web/data/' + path, import.meta.url), 'utf8'));
  return select(items, ids, key).map(x => {
    const url = new URL(coupons ? x.url : x.source);
    if (url.protocol !== 'https:' || url.username || url.password) throw Error('清單網址格式錯誤');
    if (coupons) return {
      title:x.title, area:x.area, category:x.category, offer:x.offer, threshold:x.threshold,
      validity:x.validity,
      warning:C.couponExpiry(x.validity,start) === 'expired' ? '出發前已到期' :
        C.couponExpiry(x.validity,end) === 'expired' ? '旅程中到期' : '',
      restrictions:x.note, regions:x.regions.join('、'), link:url.href
    };
    return {
      title:x.title, area:x.prefecture, address:x.address, characters:x.pokemon.join('、'),
      mapQuery:x.latitude + ',' + x.longitude, link:url.href
    };
  });
}

export async function project(config, trip) {
  validate(config);
  C.validateTrip(trip);
  const dates = C.dateRange(trip.startDate, trip.endDate);
  if (new Set(trip.days.map(d => d.date)).size !== trip.days.length ||
      trip.days.some(d => !dates.includes(d.date))) throw Error('每日日期重複或超出旅程');
  const days = trip.days.map(d => ({
    title:d.title, date:d.date, mode:d.mode, ...publicDetails(d),
    events:d.events.map(e => ({
      ...place(e), time:e.time, status:e.status, optional:e.optional === true,
      travelMode:modes.includes(e.travelMode) ? e.travelMode : d.mode
    }))
  }));
  const pages = new Map();
  for (const key of groups) {
    const ids = config.pages[key];
    if (!ids.length) continue;
    pages.set(key, ['coupons','lids'].includes(key)
      ? await catalog(key, ids, trip.startDate, trip.endDate) : select(trip[key], ids, key).map(guide));
  }
  return {
    title:trip.title, subtitle:trip.subtitle, destination:trip.destination, ...publicDetails(trip),
    start:trip.startDate, end:trip.endDate, days, pages,
    flights:trip.flights.map(reference), stays:trip.stays.map(reference)
  };
}
