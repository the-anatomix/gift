// 마을 스모크 검사 (핵심 4가지): #vil= 합류와 8채 제한·새로 고친 뒤 유지 · 광장 ↔ 집 오가기 · 주인이 없는 집 구경 전용 · 페이지 오류 0건
// 실행: cd tree/tests && node village.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8241, BASE = `http://localhost:${PORT}/tree/`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
const results = [], errors = [];
const check = (name, ok, d) => { results.push(!!ok); console.log(`${ok ? '통과' : '실패'}  ${name}${!ok && d !== undefined ? '  → ' + JSON.stringify(d) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 15000) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (_) {} if (Date.now() - t > ms) return false; await sleep(80); } }
const T = (p, fn, arg) => p.evaluate(fn, arg);
const plaza = (p) => until(() => T(p, () => !!window.__vil && window.__vil.frames > 3), 30000);
const house = (p) => until(() => T(p, () => !!window.__tree && !!window.__vilHouse && window.__tree.frames > 3), 40000);
const watch = (p) => {
  p.on('pageerror', (e) => { errors.push(e.message); console.log('   (페이지 오류)', e.message); });
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors.push(m.text()); console.log('   (콘솔 오류)', m.text()); } });
  return p;
};

(async () => {
  const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(PORT);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { // 닉네임과 캐릭터를 미리 정해 둔다 (ns 마다)
      const ns = new URLSearchParams(location.search).get('ns'), names = { va: '지우', vb: '민지', vc: '서준' };
      if (names[ns] && !localStorage.getItem('nolja-tree-name.' + ns)) localStorage.setItem('nolja-tree-name.' + ns, JSON.stringify(names[ns]));
      if (!localStorage.getItem('nolja-tree-look.' + ns)) localStorage.setItem('nolja-tree-look.' + ns, JSON.stringify({ gender: 'f', outfit: 'basic' }));
    });
    const url = (ns, h = '') => `${BASE}village.html?net=bc&ns=${ns}&st=6000&rt=500&jw=1200${h}`;
    const open = async (ns, h) => { const p = watch(await ctx.newPage()); await p.goto(url(ns, h)); await plaza(p); return p; };

    /* 1. 마을 만들기 · #vil= 합류 · 8채 제한(9번째 거절) · 새로 고쳐도 링크 없이 마을 유지 */
    const A = await open('va');
    await A.click('#mkVil');
    const vid = await until(() => T(A, () => window.__vil.member && window.__vil.id));
    const B = await open('vb', '#vil=' + vid);
    await until(() => T(B, () => window.__vil.member));
    await until(async () => (await T(A, () => window.__vil.slots.filter(Boolean).length)) === 2);
    await T(A, () => window.__vil.fake(6));
    await until(async () => (await T(B, () => window.__vil.slots.filter(Boolean).length)) === 8);
    const C = await open('vc', '#vil=' + vid);
    const cFull = await until(() => T(C, () => window.__vil.full), 12000);
    const aSlots = await T(A, () => window.__vil.slots.map((e) => e && e.roomId)), cHome = await T(C, () => window.__vil.home.id);
    const cSaved = await T(C, () => localStorage.getItem('nolja-tree-vil.vc'));
    await C.close();
    await B.goto(url('vb')); await plaza(B); // 링크 없이 다시 온다
    const bKeep = await until(() => T(B, (id) => window.__vil.member && window.__vil.id === id, vid));
    check('1. #vil= 합류 · 8채가 차면 9번째는 거절(덮어쓰지 않음) · 새로 고쳐도 링크 없이 마을 유지',
      cFull && (await C.isClosed()) && aSlots.filter(Boolean).length === 8 && !aSlots.includes(cHome) && cSaved === null && bKeep, { cFull, aSlots, cHome, cSaved, bKeep });

    /* 2. 광장 → 내 집 → "마을로" → 그 집 앞으로 */
    const bSlot = await T(B, () => window.__vil.mySlot);
    await B.click('#tabs button[data-m="list"]');
    await B.click(`#houseList button[data-slot="${bSlot}"]`);
    const inHouse = await house(B) && await T(B, () => window.__duo.mine === true && document.getElementById('vilBtn').textContent.includes('마을로'));
    await B.click('#vilBtn');
    await plaza(B);
    const near = await T(B, (i) => { const [x, z] = window.__vil.doorOf(i), p = window.__vil.pos; return Math.hypot(p.x - x, p.z - z) < 0.5 && location.pathname.endsWith('village.html'); }, bSlot);
    check('2. 광장에서 집 안으로 들어가고, "마을로"를 누르면 광장의 그 집 앞으로 돌아옴', inHouse && near, { inHouse, near });

    /* 3. A 가 집을 꾸미고 마을과 맞춘 뒤 떠나면, B 는 A 의 집에 구경 전용으로 들어가 마지막 모습을 봄 */
    const aSlot = await T(A, () => window.__vil.mySlot), aHome = await T(A, () => window.__vil.home.id);
    await T(A, (i) => window.__vil.enter(i), aSlot);
    await house(A);
    await T(A, () => window.__tree.dispatch({ t: 'put', id: 'vs1', k: 'sofa', i: 1, j: 6, r: 1 }));
    const synced = await until(async () => (await T(B, (id) => window.__vil.snaps[id] > 0 && window.__vil.where(id) === 'home', aHome)), 12000);
    await T(A, () => window.__vilHouse.goVillage());
    await plaza(A);
    await A.close();
    const gone = await until(async () => (await T(B, (id) => window.__vil.where(id), aHome)) === '', 12000);
    await T(B, (i) => window.__vil.enter(i), aSlot);
    await house(B);
    const view = await until(() => T(B, () => window.__vilHouse.off && window.__duo.canEdit === false && window.__tree.S.items.has('vs1') && document.getElementById('toast').textContent.includes('자리를 비워 구경 전용')), 8000);
    const noTake = await T(B, () => window.__duo.mode !== 'waiting'); // 주인 대신 방을 맡지 않았다
    check('3. 주인이 없는 집은 마지막 사본으로 구경 전용(canEdit=false) 입장, 꾸민 소파가 보임', synced && gone && view && noTake, { synced, gone, view, noTake, mode: await T(B, () => window.__duo.mode) });

    /* 4. 페이지·콘솔 오류 */
    check('4. 페이지 런타임 오류 0건', errors.length === 0, errors);
  } catch (e) { console.log('검사 중 오류', e); results.push(false); }
  finally { await browser.close(); server.close(); }
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} 통과`);
  process.exit(ok === results.length ? 0 : 1);
})();
