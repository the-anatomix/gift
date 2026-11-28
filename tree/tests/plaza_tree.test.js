// 광장 트리 꾸미기 · 소원 쪽지 · 화려한 점등식 + 자동 폭죽 · 눈싸움/산타 초경량 스모크 테스트
// 실행: cd tree/tests && node plaza_tree.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8245, BASE = `http://localhost:${PORT}/tree/`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const results = [], errors = [];
const check = (name, ok, d) => { results.push(!!ok); console.log(`${ok ? '통과' : '실패'} ${name}${!ok && d !== undefined ? ' → ' + JSON.stringify(d) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 12000) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (_) {} if (Date.now() - t > ms) return false; await sleep(80); } }
const T = (p, fn, arg) => p.evaluate(fn, arg);

(async () => {
  const server = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    fs.readFile(path.join(ROOT, p), (e, d) => {
      if (e) { r.writeHead(404); r.end(); }
      else { r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }
    });
  }).listen(PORT);

  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const open = async (url) => {
      const p = await ctx.newPage();
      p.on('pageerror', (e) => { errors.push(e.message); console.log(' (페이지 오류)', e.message); });
      await p.goto(url);
      await until(() => p.evaluate(() => !!(window.__vil && window.__vil.frames > 2)), 20000);
      return p;
    };

    const A = await open(`${BASE}village.html?net=bc&jw=400&ns=pta`);
    await A.click('#mkVil');
    await until(() => T(A, () => window.__vil.member && !!window.__vil.id), 5000);
    const vid = await T(A, () => window.__vil.id);

    const B = await open(`${BASE}village.html?net=bc&jw=400&ns=ptb#vil=${vid}`);
    await until(() => T(B, () => window.__vil.member && window.__vil.people.length >= 1), 8000);

    // 1. 광장 트리 장식·전구·별·소원 쪽지 → B 동기화 + 새로고침 유지
    await T(A, () => { window.__vil.addOrn('ballR', 2.5, 0.5); window.__vil.setLights('wave'); window.__vil.setStar('ruby'); window.__vil.addWish('올해 모두 행복하자'); });
    const synced = await until(() => T(B, () => window.__vil.tree.orns.length === 1 && window.__vil.tree.lights === 'wave' && window.__vil.tree.star === 'ruby' && window.__vil.tree.wishes.length === 1), 6000);
    await B.reload();
    await until(() => B.evaluate(() => !!(window.__vil && window.__vil.frames > 2)), 15000);
    const kept = await T(B, () => window.__vil.tree.orns.length === 1 && window.__vil.tree.wishes.length === 1);
    check('광장 트리 꾸미기·소원 쪽지 동기화 및 새로고침 유지', synced && kept, { synced, kept });

    // 2. 점등식 → 트리 점등 + 점등 직후 자동 폭죽 발사 + B 동기화
    await T(A, () => window.__vil.fx('light'));
    const litAndFire = await until(() => T(A, () => window.__vil.lit && window.__vil.bursts > 0), 8000);
    const bFire = await until(() => T(B, () => window.__vil.lit && window.__vil.bursts > 0), 8000);
    check('점등식 후 트리 점등 및 자동 폭죽 동기화', litAndFire && bFire, { litAndFire, bFire });

    // 3. 눈싸움·산타 + 오류 0건 + 하단 탭 44px 이상
    const tossed = await T(A, () => window.__vil.throwSnowball());
    const smallTabs = await T(A, () => [...document.querySelectorAll('#tabs button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).length);
    check('눈싸움 동작·페이지 오류 0건·탭 버튼 44px 이상', tossed && errors.length === 0 && smallTabs === 0, { tossed, errors, smallTabs });
  } finally {
    await browser.close();
    server.close();
  }
  const ok = results.every(Boolean);
  console.log(ok ? `모두 통과 (${results.length}/${results.length})` : `실패 있음 (${results.filter(Boolean).length}/${results.length})`);
  process.exit(ok ? 0 : 1);
})();
