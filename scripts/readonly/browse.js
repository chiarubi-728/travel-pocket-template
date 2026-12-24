(() => {
  'use strict';
  const root = document.documentElement;
  const palette = document.getElementById('palette');
  palette.value = root.dataset.pocketPalette;
  palette.hidden = false;
  palette.onchange = () => { root.dataset.pocketPalette = palette.value; };

  const pages = [...document.querySelectorAll('[data-page]')];
  function navigate() {
    const target = document.getElementById(location.hash.slice(1));
    const active = target?.closest('[data-page]') || pages[0];
    for (const page of pages) page.hidden = page !== active;
    for (const a of document.querySelectorAll('body > nav a')) {
      if (a.hash === '#'+active.id) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    if (target?.hasAttribute('data-day')) target.scrollIntoView();
    else window.scrollTo(0,0);
  }
  addEventListener('hashchange',navigate);
  navigate();

  // Mirror TravelCore.timeWindow for browser-only refresh. No trip object is embedded.
  function windowOf(stop) {
    const value = stop.querySelector('time').textContent.normalize('NFKC').trim();
    const m = value.replace(/^(?:建議\s*)?(?:大?約\s*)?/,'')
      .match(/^([01]?\d|2[0-3]):([0-5]\d)(?:\s*[-–—－〜～~至]\s*([01]?\d|2[0-3]):([0-5]\d))?(?!\d)/);
    if (!m) return null;
    const start = +m[1]*60 + +m[2];
    return {start, end:m[3] ? Math.max(start,+m[3]*60 + +m[4]) : start};
  }
  const days = [...document.querySelectorAll('[data-day]')].sort((a,b) => a.dataset.day.localeCompare(b.dataset.day));
  const box = document.getElementById('now');
  const label = stop => stop.querySelector('time').textContent + ' ' + stop.querySelector('h3').textContent;
  function show(text,day,stop,meeting=false) {
    const line = document.createElement(day ? 'a' : 'p');
    if (day) line.href = '#'+day.id;
    line.textContent = text;
    box.append(line);
    if (stop) {
      const nav = stop.querySelector(meeting ? '[data-explicit-map]' : '[data-navigation]');
      if (nav) {
        const a = nav.cloneNode(true);
        if (meeting) a.textContent = '集合地點地圖';
        box.append(a);
      }
    }
  }
  function refresh() {
    const clock = new Date(), minute = clock.getHours()*60 + clock.getMinutes();
    const pad = n => String(n).padStart(2,'0');
    const date = [clock.getFullYear(),pad(clock.getMonth()+1),pad(clock.getDate())].join('-');
    const {start,end} = root.dataset;
    box.hidden = false;
    box.replaceChildren();
    if (date < start) return show('距離出發還有 '+((Date.parse(start)-Date.parse(date))/86400000)+' 天');
    if (date > end) return show('旅程回顧');
    const today = days.find(d => d.dataset.day === date);
    show('今天 · '+date,today);
    for (const stop of today?.querySelectorAll('[data-meet]') || []) show('集合提醒 · '+label(stop),today,stop,true);
    for (const day of days) {
      if (day.dataset.day < date) continue;
      const choices = [...day.querySelectorAll('[data-planned]')].map(stop => ({stop,slot:windowOf(stop)}));
      const next = choices.filter(x => x.slot && (day !== today || x.slot.end >= minute))
        .sort((a,b) => a.slot.start-b.slot.start)[0] || choices.find(x => !x.slot);
      if (next) {
        const when = day === today ? '' : day.dataset.day+' ';
        return show((next.slot ? '下一站 · ' : '時間未定，僅供參考 · ')+when+label(next.stop),day,next.stop);
      }
    }
    show('目前沒有接下來的行程。');
  }
  refresh();
  setInterval(refresh,30000);
  document.addEventListener('visibilitychange',refresh);
})();
