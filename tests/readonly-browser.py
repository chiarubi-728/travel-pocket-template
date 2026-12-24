"""Optional offline browser checks. Requires Python Playwright and Chromium."""
import json
import shutil
import subprocess
import tempfile
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT / 'examples/readonly'


def build(tmp, name, trip, pages):
    cfg = json.loads((EXAMPLE / 'config.json').read_text())
    cfg['pages'] = pages
    (tmp / 'config.json').write_text(json.dumps(cfg))
    (tmp / 'trip.json').write_text(json.dumps(trip))
    out = tmp / name
    subprocess.run(['node', ROOT / 'scripts/build-readonly.mjs', tmp / 'config.json',
                    tmp / 'trip.json', out], check=True, capture_output=True)
    return out


def check(browser, url, js, width):
    ctx = browser.new_context(java_script_enabled=js, viewport={'width': width, 'height': 820},
                              timezone_id='Asia/Taipei', service_workers='block')
    page = ctx.new_page()
    page.set_default_timeout(3500)
    requests, errors = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: requests.append((r.method, r.url.split('#')[0])))
    page.route('**/*', lambda route: route.continue_() if route.request.url.split('#')[0] == url
               and route.request.method == 'GET' else route.abort())
    if js:
        page.clock.set_fixed_time('2030-03-30T20:00:00+08:00')
    page.goto(url + '#setup')
    assert not page.locator('form, input, textarea, dialog, [contenteditable], #setup').count()
    assert not page.locator('a[href*="/api/"]').count()
    assert page.locator('body').evaluate('b => b.scrollWidth <= innerWidth')
    for label in ['示範旅店', '測試航班 XX000', '海港站集合', '10:00', '2030-04-01']:
        assert label in page.locator('main').inner_text(), label
    assert 'TestPier' in page.get_by_text('上車地圖', exact=True).first.get_attribute('href')
    assert 'TestLight' in page.get_by_text('下車地圖', exact=True).first.get_attribute('href')
    if js:
        now = page.locator('#now')
        assert '還有 2 天' in now.inner_text()
        for time, text in [('04-01T09:59','下一站 · 10:00 海港站集合'),
                           ('04-01T11:45','下一站 · 建議 11:00–12:00 燈塔展望台'),
                           ('04-01T12:01','僅供參考'), ('04-02T08:00','晨光市集'),
                           ('04-02T16:00','沒有接下來的行程'), ('04-03T09:00','旅程回顧')]:
            page.clock.set_fixed_time('2030-' + time + ':00+08:00')
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            assert text in now.inner_text(), now.inner_text()
            assert ('集合提醒' in now.inner_text()) == time.startswith('04-01')
            assert '跳過測站' not in now.inner_text() and '已訪測站' not in now.inner_text()
        assert page.locator('#palette').input_value() == 'forest'
        page.select_option('#palette','rose')
        assert page.locator('html').evaluate("x=>getComputedStyle(x).getPropertyValue('--ocean')") == '#773c55'
        for key in ['routes','transport','food','gifts','bookmarks','coupons','lids']:
            page.locator(f'body > nav a[href="#{key}"]').click()
            page.locator('#'+key).wait_for()
            assert page.locator('body').evaluate('b => b.scrollWidth <= innerWidth')
            if key == 'routes':
                assert '跳過測站' not in page.locator('#routes').inner_text()
                assert 'travelmode=transit' in page.locator('#routes a').first.get_attribute('href')
            if key in ('coupons','lids'):
                page.locator('#'+key+' select').last.select_option(index=1)
                assert page.locator('#'+key+' article:visible').count() == 1
        for value in ['setup','import','api/journal','unknown','d1']:
            page.evaluate('v=>{location.hash=v}', value)
            page.locator('#trip').wait_for()
            assert not page.locator('form, input, textarea, dialog, [contenteditable]').count()
        if url.startswith('http'):
            assert page.evaluate('localStorage.length + sessionStorage.length') == 0
            assert not ctx.cookies()
    else:
        assert page.locator('#now').is_hidden()
        assert page.locator('#coupons').is_visible() and page.locator('#lids').is_visible()
    assert not errors, errors
    assert requests == [('GET',url)], requests
    ctx.close()


def run():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        trip = json.loads((EXAMPLE / 'trip.json').read_text())
        events = trip['days'][0]['events']
        for i, (status, label) in enumerate([('skipped','跳過測站'),('done','已訪測站')]):
            events.append(dict(events[0], id='alt'+str(i), title=label, status=status,
                               mapQuery=label, time='09:59'))
        pages = dict(food=['f1'], gifts=['g1'], bookmarks=['b1'], coupons=['saved-p','depo'],
                     lids=['496','497'])
        out = build(Path(tmp), 'browser', trip, pages)
        hits = []

        class Handler(SimpleHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=str(out / 'static'), **kwargs)

            def do_GET(self):
                hits.append(self.path)
                super().do_GET()

        with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            base = f'http://127.0.0.1:{server.server_port}/'
            browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
            for url in [base, (out / 'travel-pocket.html').as_uri()]:
                for js in [True,False]:
                    for width in [390,1280]:
                        check(browser,url,js,width)
                        print(url.split(':')[0], 'JS',js,width,'OK')
            browser.close()
            assert hits == ['/']*4, hits
            for path in ['setup','api/journal','server/index.js','data/trip.json']:
                try:
                    urlopen(base+path, timeout=3)
                    raise AssertionError(path)
                except HTTPError as error:
                    assert error.code == 404
            server.shutdown()


if __name__ == '__main__':
    run()
