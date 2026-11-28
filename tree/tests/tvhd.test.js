// TV · 영화관 스크린 HD 스모크 검사 (핵심 3가지): 동영상이 VideoTexture(원래 해상도)로 · 화질 단추(고화질 ↔ 보통)와 기억 · 페이지 오류 0건
// 실행: cd tree/tests && node tvhd.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = 8243, BASE = `http://localhost:${PORT}/tree/?ns=hd`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
const results = [], errors = [];
const check = (name, ok, d) => { results.push(!!ok); console.log(`${ok ? '통과' : '실패'}  ${name}${!ok && d !== undefined ? '  → ' + JSON.stringify(d) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 12000) { const t = Date.now(); for (;;) { try { const v = await fn(); if (v) return v; } catch (_) {} if (Date.now() - t > ms) return false; await sleep(80); } }
const T = (p, fn, arg) => p.evaluate(fn, arg);
const ready = (p) => until(() => T(p, () => !!(window.__tree && window.__play && window.__tree.frames > 3)), 30000);

(async () => {
  const server = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(PORT);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(() => { window.__bare = true; localStorage.setItem('nolja-tree-look.hd', JSON.stringify({ gender: 'f', outfit: 'basic' })); });
    const A = await ctx.newPage();
    A.on('pageerror', (e) => { errors.push(e.message); console.log('   (페이지 오류)', e.message); });
    A.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) { errors.push(m.text()); console.log('   (콘솔 오류)', m.text()); } });
    await A.goto(BASE); await ready(A);
    await T(A, () => window.__tree.dispatch({ t: 'put', id: 'tv', k: 'tv', i: 0, j: 9, r: 1 }));
    await T(A, () => window.__play.open('tv')); await sleep(400);

    /* 1. 720p 동영상을 넣으면 화면이 VideoTexture(원래 해상도)로 바뀌고 선명하게 거른다 */
    const b64 = await A.evaluate(() => new Promise((ok, no) => {
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const g = c.getContext('2d'); let k = 0;
      const paint = () => { g.fillStyle = '#E01010'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#fff'; g.fillRect((k++ * 12) % 1200, 300, 60, 60); };
      paint(); const iv = setInterval(paint, 40);
      const rec = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' }), parts = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.onstop = () => { clearInterval(iv); const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.onerror = no; fr.readAsDataURL(new Blob(parts, { type: 'video/webm' })); };
      rec.start(); setTimeout(() => rec.stop(), 900);
    }));
    await A.setInputFiles('#tvFile', { name: 'hd.webm', mimeType: 'video/webm', buffer: Buffer.from(b64, 'base64') });
    const scr = await until(() => T(A, () => { const s = window.__play.screen; return s && s.video && s.w >= 1280 ? s : null; }), 12000);
    const red = await until(async () => { const c = await T(A, () => window.__play.pixel(240, 135)); return c[0] > 150 && c[1] < 90; }, 5000); // 예전 그림판(pixel)도 그대로 읽힌다
    check('1. 동영상을 넣으면 TV_MAT.map 이 VideoTexture(1280×720), anisotropy ≥ 4 · 선형 거르기 · sRGB', !!scr && scr.h >= 720 && scr.aniso >= 4 && scr.min && scr.mag && scr.srgb && red, { scr, red });

    /* 2. 화질 단추: 고화질 ↔ 보통, 새로 고쳐도 기억 */
    const before = await A.textContent('#playQ');
    await A.tap('#playQ');
    const after = await A.textContent('#playQ'), q1 = await T(A, () => window.__play.quality);
    const size = await A.evaluate(() => { const r = document.getElementById('playQ').getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; });
    await A.reload(); await ready(A);
    await T(A, () => window.__play.open('tv')); await sleep(400);
    const kept = await A.textContent('#playQ'), q2 = await T(A, () => window.__play.quality), pre = await T(A, () => window.__play.preset());
    await A.tap('#playQ');
    const back = await T(A, () => window.__play.quality);
    check('2. 화질 단추 고화질 → 보통 전환, 새로 고친 뒤에도 "보통" 유지 (480p·20fps·900kbps), 다시 누르면 고화질',
      before === '화질: 고화질' && after === '화질: 보통' && q1 === 'sd' && size && kept === '화질: 보통' && q2 === 'sd' && pre.h === 480 && pre.fps === 20 && pre.bps === 900000 && back === 'hd', { before, after, q1, size, kept, q2, pre, back });

    /* 3. 페이지·콘솔 오류 */
    check('3. 페이지 런타임 오류 0건', errors.length === 0, errors);
  } catch (e) { console.log('검사 중 오류', e); results.push(false); }
  finally { await browser.close(); server.close(); }
  const ok = results.filter(Boolean).length;
  console.log(`\n${ok}/${results.length} 통과`);
  process.exit(ok === results.length ? 0 : 1);
})();
