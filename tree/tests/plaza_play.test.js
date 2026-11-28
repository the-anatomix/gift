// 광장으로 옮겨 온 집 놀이 스모크 테스트: 👁 1인칭 보기(조이스틱·걷기·기억) · ⛄ 눈사람 세우기(동기화·저장) · 🎁 선물 찾기(같이 줍기)
// 실행: cd tree/tests && node plaza_play.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8246, BASE = `http://localhost:${PORT}/tree/`;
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
    const ready = (p) => until(() => p.evaluate(() => !!(window.__vil && window.__vil.frames > 2)), 20000);
    const open = async (url) => {
      const p = await ctx.newPage();
      p.on('pageerror', (e) => { errors.push(e.message); console.log(' (페이지 오류)', e.message); });
      await p.goto(url);
      await ready(p);
      return p;
    };

    const A = await open(`${BASE}village.html?net=bc&jw=400&ns=ppa`);
    await A.click('#mkVil');
    await until(() => T(A, () => window.__vil.member && !!window.__vil.id), 5000);
    const vid = await T(A, () => window.__vil.id);
    const B = await open(`${BASE}village.html?net=bc&jw=400&ns=ppb#vil=${vid}`);
    await until(() => T(B, () => window.__vil.member && window.__vil.people.length >= 1), 8000);

    // 1. 1인칭: 👁 → 눈높이 시점·내 아바타 숨김·조이스틱, 보는 쪽으로 걷기, ← 로 고개 돌리기
    await A.bringToFront();
    await A.click('#pov');
    const on = await T(A, () => { const v = window.__vil.view; return window.__vil.fp && !v.meShown && v.stick && Math.abs(v.eye[1] - 1.18) < 0.01; });
    await T(A, () => window.__vil.aim(0)); // +z 쪽을 본다
    const p0 = await T(A, () => window.__vil.pos);
    await A.keyboard.down('w'); await sleep(600); await A.keyboard.up('w');
    const p1 = await T(A, () => window.__vil.pos);
    const walked = p1.z - p0.z > 0.8 && Math.abs(p1.x - p0.x) < 0.2;
    const y0 = await T(A, () => window.__vil.view.yaw);
    await A.keyboard.down('ArrowLeft'); await sleep(300); await A.keyboard.up('ArrowLeft');
    const turned = (await T(A, () => window.__vil.view.yaw)) - y0 > 0.3;
    check('1인칭 보기·보는 쪽으로 걷기·고개 돌리기', on && walked && turned, { on, walked, turned, p0, p1 });

    // 2. 눈사람: 내 앞에 세우면 B 에도 생기고, B 가 새로 고쳐도 남는다
    const built = await T(A, () => window.__vil.buildSnowman());
    const bSees = await until(() => T(B, () => window.__vil.men.length === 1 && window.__vil.menShown === 1), 6000);
    await B.reload(); await ready(B);
    const kept = await until(() => T(B, () => window.__vil.men.length === 1 && window.__vil.menShown === 1), 4000);
    check('눈사람 세우기 동기화 및 새로고침 유지', built && bSees && kept, { built, bSees, kept });

    // 3. 선물 찾기: A 가 시작 → B 에도 같은 판, B 가 가장 가까운 선물에 걸어가 주우면 A 에서도 줄어든다
    await until(() => T(B, () => window.__vil.member && window.__vil.people.length >= 1), 8000);
    await until(() => T(A, () => window.__vil.people.length >= 1), 8000);
    const started = await T(A, () => window.__vil.huntStart());
    const g = await T(A, () => window.__vil.hunt && window.__vil.hunt.g);
    const total = await T(A, () => window.__vil.hunt.pts.length);
    const bGot = await until(() => T(B, (gg) => window.__vil.hunt && window.__vil.hunt.g === gg, g), 6000);
    await B.bringToFront();
    await T(B, () => { const me = window.__vil.pos, h = window.__vil.hunt; const best = h.pts.filter((p) => !p[2]).sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z))[0]; window.__vil.walkTo(best[0], best[1], -1); });
    const bMine = await until(() => T(B, () => window.__vil.hunt && window.__vil.hunt.mine >= 1), 12000);
    const aSaw = await until(() => T(A, (n) => window.__vil.hunt && window.__vil.hunt.left < n, total), 6000);
    check('선물 찾기 시작 동기화·같이 줍기', started && total >= 3 && bGot && bMine && aSaw, { started, total, bGot, bMine, aSaw });

    // 4. 1인칭 기억(새로고침) · 오류 0건 · 👁 단추와 조이스틱 44px 이상
    await A.bringToFront();
    await A.reload(); await ready(A);
    const remembered = await T(A, () => window.__vil.fp && !window.__vil.view.meShown);
    const small = await T(A, () => ['#pov', '#stick'].filter((s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }));
    check('1인칭 기억·페이지 오류 0건·단추 44px 이상', remembered && errors.length === 0 && small.length === 0, { remembered, errors, small });
  } finally {
    await browser.close();
    server.close();
  }
  const ok = results.every(Boolean);
  console.log(ok ? `모두 통과 (${results.length}/${results.length})` : `실패 있음 (${results.filter(Boolean).length}/${results.length})`);
  process.exit(ok ? 0 : 1);
})();
