import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build} from '../scripts/build-readonly.mjs';
import {render} from '../scripts/readonly/render.mjs';

const path = rel => fileURLToPath(new URL('../'+rel,import.meta.url));
const read = file => readFileSync(file,'utf8');
const fixture = name => JSON.parse(read(path('examples/readonly/'+name+'.json')));
const markers = {
  food:['f1','美食','海風食堂'],
  gifts:['g1','伴手禮','星砂餅乾'],
  bookmarks:['b1','收藏','木棧道觀景點'],
  coupons:['saved-p','優惠券','AEON STYLE','en.aeonmall.global','查看原券','出發前已到期'],
  lids:['496','寶可夢水溝蓋','ノココッチ','local.pokemon.jp','36.699986']
};
const keys = Object.keys(markers);
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(),'pocket-test-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function synthetic() {
  const x = fixture('trip');
  const privateFields = {passport:'PRIVATE_DOC',phone:'PRIVATE_PHONE',email:'PRIVATE_EMAIL',
    bookingCode:'PRIVATE_CODE',record:'PRIVATE_RECORD',note:'PRIVATE_NOTE',
    url:'https://example.test/reservation?token=PRIVATE_TOKEN',extra:{title:'PRIVATE_EXTRA'}};
  Object.assign(x,privateFields,{id:'PRIVATE_TRIP_ID',visits:{PRIVATE_VISIT:true},
    notes:'PRIVATE_NOTES',couponShortcuts:['PRIVATE_SHOP'],travelers:['PRIVATE_NAME']});
  for (const d of x.days) {
    Object.assign(d,privateFields);
    for (const e of d.events) Object.assign(e,privateFields);
  }
  for (const k of ['food','gifts','bookmarks','flights','stays']) Object.assign(x[k][0],privateFields);
  for (const k of ['food','gifts','bookmarks']) {
    x[k].push({id:'unselected',title:'PRIVATE_OTHER',transport:true});
  }
  x.flights[0].boardingMap = 'https://example.test/PRIVATE_BOARD';
  x.stays[0].confirmation = 'PRIVATE_RESERVATION';
  x.stays[0].arrivalMap = 'https://www.google.com/maps/search/?query=Test&token=PRIVATE_QUERY';
  x.food[0].category = {nested:'PRIVATE_CLASS'};
  x.days[0].events[1].travelMode = 'PRIVATE_MODE';
  x.days[0].events[0].id = 'PRIVATE_STOP';
  x.days[0].events[2].title = '</script><img src=x onerror="alert(1)"> & $&';
  return x;
}
const unsafe = /PRIVATE_|<form|<input|<textarea|<dialog|contenteditable|import-file|#setup|\/api\/|fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|\.setItem|localStorage|indexedDB|serviceWorker|worker\.js|POCKET_SHARED_WRITES|<script[^>]+src|<img|<iframe|<object|<embed|<base\b|旅行紀錄|匯入|編輯|備份|example\.test|Alpen／SPORTS|ジグザグマ/i;

for (let mask=0;mask<32;mask++) {
  test('readonly projection '+mask.toString(2).padStart(5,'0'), async t => {
    const dir = temp(t), out = join(dir,'out');
    const config = fixture('config');
    keys.forEach((k,i) => { config.pages[k] = mask & (1<<i) ? [markers[k][0]] : []; });
    const trip = synthetic();
    const configFile = join(dir,'config.json'), tripFile = join(dir,'trip.json');
    writeFileSync(configFile,JSON.stringify(config));
    writeFileSync(tripFile,JSON.stringify(trip));
    await build(configFile,tripFile,out);
    assert.deepEqual(readdirSync(out).sort(),['static','travel-pocket.html']);
    assert.deepEqual(readdirSync(join(out,'static')),['index.html']);
    const html = read(join(out,'static/index.html'));
    assert.equal(html,read(join(out,'travel-pocket.html')));
    assert.equal(html,await render(config,trip));
    assert.doesNotMatch(html,unsafe);
    const plain = html.replace(/<script>[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>/g,'');
    for (const value of ['2030-04-01','10:00','海港站集合','示範旅店','測試航班 XX000',
      '上車地圖','下車地圖','已確認','TestPier','TestLight','www.google.com/maps/dir/',
      'data-pocket-palette="forest"','&lt;/script&gt;&lt;img','&amp; $&amp;']) {
      assert.ok(plain.includes(value),value);
    }
    for (const k of keys) {
      const enabled = !!config.pages[k].length;
      for (const value of ['id="'+k+'"','href="#'+k+'"',...markers[k].slice(1)]) {
        assert.equal(html.includes(value),enabled,value);
      }
    }
    assert.equal(read(tripFile),JSON.stringify(trip));
  });
}

test('CLI rejects invalid or unsupported inputs without output or stale-file mixing', async t => {
  const dir = temp(t), out = join(dir,'out'), config = join(dir,'config.json');
  const trip = path('examples/readonly/trip.json');
  const call = (...args) => spawnSync(process.execPath,[path('scripts/build-readonly.mjs'),...args],
    {cwd:dir,encoding:'utf8'});
  assert.equal(call().status,1);
  const good = fixture('config'), pages = good.pages;
  for (const override of [
    {mode:'local'},{mode:'shared'},{mode:'readonly '},{mode:null},{travelers:true},
    {palette:'<script>'},{pages:null},{pages:{}},{pages:{...pages,random:[]}},
    {pages:{...pages,food:true}},{pages:{...pages,food:['f1','f1']}},
    {pages:{...pages,gifts:['*']}},{pages:{...pages,lids:[496]}},
    {pages:{...pages,coupons:['missing']}},{pages:{...pages,lids:['missing']}}
  ]) {
    writeFileSync(config,JSON.stringify({...good,...override}));
    const r = call(config,trip,out);
    assert.equal(r.status,1,JSON.stringify(override));
    assert.equal(existsSync(out),false);
  }
  writeFileSync(config,'{"mode":"shared",'+JSON.stringify(good).slice(1));
  assert.equal(call(config,trip,out).status,1);
  assert.equal(existsSync(out),false);
  writeFileSync(config,'{ PRIVATE_QUERY');
  const r = call(config,trip,out);
  assert.equal(r.status,1);
  assert.doesNotMatch(r.stderr,/PRIVATE_QUERY/);
  writeFileSync(config,JSON.stringify(good));
  assert.equal(call(config,trip,out).status,0);
  const old = read(join(out,'travel-pocket.html'));
  assert.equal(call(config,trip,out).status,1);
  assert.equal(read(join(out,'travel-pocket.html')),old);
});

test('stay-only trip, custom palette, no transport, invalid trip and ambiguous selection', async () => {
  const trip = fixture('trip'), config = fixture('config');
  trip.flights = trip.days = [];
  const vars = ['ocean','palette-bg','gold','ocean-soft','paper','line','coral','ink','muted'];
  config.palette = Object.fromEntries(vars.map(k => [k,'#335577']));
  const html = await render(config,trip);
  assert.match(html,/示範旅店/);
  assert.doesNotMatch(html,/交通與訂票|路線圖/);
  assert.match(html,/--ocean:#335577/);
  await assert.rejects(render(config,{...trip,food:[...trip.food,...trip.food]}));
  await assert.rejects(render(config,{...trip,endDate:'2030-04-31'}));
  await assert.rejects(render(config,{...trip,schemaVersion:2}));
  config.palette.ink = '#000000}</style>';
  await assert.rejects(render(config,trip));
});

test('explicit public details survive, legacy notes and unselected public details do not', async () => {
  const trip=synthetic(), config=fixture('config');
  trip.publicNote='全團提早15分鐘';
  trip.days[0].publicNote='公共集合提醒';
  trip.days[0].events[0].publicNote='第三號門集合 <script>';
  trip.days[0].events[0].publicUrl='https://example.org/timetable';
  trip.stays[0].publicNote='15:00 後可入住';
  trip.flights[0].publicUrl='https://example.org/flight-info';
  trip.food[0].publicNote='已選餐廳開門';
  trip.food[1].publicNote='PRIVATE_UNSELECTED_PUBLIC_NOTE';
  const html=await render(config,trip);
  for(const value of ['全團提早15分鐘','公共集合提醒','第三號門集合 &lt;script&gt;',
      'https://example.org/timetable','https://example.org/flight-info','15:00 後可入住','已選餐廳開門']) {
    assert.ok(html.includes(value),value);
  }
  assert.doesNotMatch(html,/PRIVATE_/);
  config.pages.food=[];
  assert.doesNotMatch(await render(config,trip),/已選餐廳開門|PRIVATE_/);
  for(const value of ['http://example.org/x','https://me:pass@example.org/path','https://example.org/path?token=secret',
      'https://example.org/path#secret','javascript:alert(1)','https://example.org:8443/path', 42]) {
    trip.publicUrl=value;
    await assert.rejects(render(config,trip),/publicUrl/);
  }
  delete trip.publicUrl;
  for(const value of [null, {private:'PRIVATE_VALUE'}]) {
    trip.publicNote=value;
    await assert.rejects(render(config,trip),/publicNote/);
  }
});

test('meeting map uses explicitly supplied map only; ordinary next navigation preserves destination', async () => {
  const trip=fixture('trip'), config=fixture('config');
  const [a,b]=trip.days[0].events;
  a.mapQuery=''; a.url='https://maps.app.goo.gl/ExplicitPublicMeeting';
  b.mapQuery=''; b.title='南門集合'; b.url='https://example.org/non-public'; b.status='done';
  const html=await render(config,trip);
  assert.match(html,/<li data-planned data-meet>[\s\S]*?href="https:\/\/maps.app.goo.gl\/ExplicitPublicMeeting"[^>]*data-explicit-map/);
  const done=html.match(/<li data-meet>[\s\S]*?<\/li>/)?.[0];
  assert.ok(done);
  assert.doesNotMatch(done,/data-explicit-map|non-public/);
  assert.match(done,/data-navigation/);
  assert.match(html,/querySelector\(meeting \? '\[data-explicit-map\]' : '\[data-navigation\]'\)/);
});
