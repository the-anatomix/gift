// 놀자방 · 우리 마을 광장
// 친구들의 집 8채가 눈 덮인 광장 둘레에 모여 있다. 가운데에는 큰 크리스마스 트리, 둘레에는 가로등과 전구 줄.
// 광장에서는 집 안을 그리지 않는다(집 겉모습 + 트리 + 광장의 사람들만): 폰에서도 가볍게.
// 집을 누르거나 현관 앞에서 "들어가기"를 누르면 그 집(index.html)으로 간다.
//   주인이 집에 있으면 같이 노는 링크(#r=)로, 없으면 마지막으로 받은 집 사본을 구경 전용(#v=)으로 연다.
// 마을 명단과 집 사본은 vil.js, 연결은 net.js(PeerJS · ?net=bc).
import { THREE } from './kit.js';
import { makeAvatar, cleanLook, DEFAULT_LOOK, ACTS } from './avatar.js';
import { makeHood } from './hood.js';
import { makeVil, vilSync, VIL_MAX, rnd } from './vil.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const NET = Q.get('net') === 'bc' ? 'bc' : 'peer';
const JOIN_WAIT = parseInt(Q.get('jw'), 10) > 0 ? parseInt(Q.get('jw'), 10) : 2500; // 링크로 처음 왔을 때 명단을 기다리는 시간
const NS = (Q.get('ns') || '').replace(/[^a-z0-9]/g, '').slice(0, 8);
const key = (k) => 'nolja-tree-' + k + (NS ? '.' + NS : '');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 기억하지 못해도 논다 */ } },
  del(k) { try { localStorage.removeItem(k); } catch (_) { /* 무시 */ } },
};
const ss = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 무시 */ } },
  del(k) { try { sessionStorage.removeItem(k); } catch (_) { /* 무시 */ } },
};
const clean = (s, n) => [...String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
const hood = makeHood({ store, key });
const vil = makeVil({ store, key });

/* ───────── 나 ───────── */
const myName = clean(store.get(key('name')), 12);
const look = cleanLook({ ...(store.get(key('look')) || DEFAULT_LOOK), ...(myName ? { name: myName } : {}) });
if (!hood.home) hood.setHome(rnd(10), rnd(6), false); // 내 집이 아직 없으면 지금 정한다 (처음 초대할 때와 같은 규칙: 한 번 정하면 그대로)
const home = hood.home;
// 내 집의 지금 모습: 같이 꾸미는 방으로 열어 두었으면 그 방, 아니면 혼자 꾸미는 방
function ownState() {
  const a = store.get(key('room') + '-' + home.id), b = store.get(key('room'));
  return (hood.home && hood.home.open ? a || b : b || a) || null;
}
const ownSnap = () => { const st = ownState(); return st ? vil.putOwn(home.id, st, myName) : null; };

/* ───────── 어느 마을인지 ───────── */
// #vil=이름 → 그 마을에 들어간다 (아직 자리를 받기 전에는 기기에 적지 않는다)
// 링크가 없으면 전에 들어간 마을로, 그것도 없으면 새 마을 만들기를 보여 준다
let member = false, joining = false, full = false;
{
  const m = /^#vil=([a-z0-9]{6,20})$/.exec(location.hash);
  if (m && !(vil.id === m[1] && vil.slotOf(home.id) >= 0 && vil.saved())) { vil.use(m[1], true); joining = true; }
  else if (vil.id) { member = vil.slotOf(home.id) >= 0; joining = !member; }
}
const back = ss.get(key('vgo')); // 집에서 "마을로" 돌아왔으면 그 집 앞에 선다
ss.del(key('vgo'));

/* ───────── 렌더러와 장면 ───────── */
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }); }
catch (e) { $('loading').textContent = '이 기기에서는 3D 마을을 열 수 없어요'; throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0D1530);
scene.fog = new THREE.Fog(0x0D1530, 26, 60);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
scene.add(new THREE.HemisphereLight(0x8C9CD8, 0x2A2440, 1.15));
const moon = new THREE.DirectionalLight(0xC8D4FF, 0.75); moon.position.set(-12, 22, 8); scene.add(moon);
const treeLight = new THREE.PointLight(0xFFC27A, 2.2, 22, 1.4); treeLight.position.set(0, 4, 0); scene.add(treeLight);

const lam = (hex) => new THREE.MeshLambertMaterial({ color: hex });
const basic = (hex) => new THREE.MeshBasicMaterial({ color: hex });
const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

// 글씨 판 (이름표·말풍선·안내). lines = 줄들, 돌려주는 것 = 화면을 늘 바라보는 그림
function label(lines, { bg = 'rgba(255,252,245,.94)', fg = '#2B1D14', h = 0.42, bold = 800 } = {}) {
  lines = Array.isArray(lines) ? lines : [lines];
  const fs = 44, pad = 22, lh = fs * 1.3, c = document.createElement('canvas'), x = c.getContext('2d');
  x.font = `${bold} ${fs}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
  const w = Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width)) + pad * 2), H = Math.ceil(lines.length * lh + pad);
  c.width = Math.min(1024, w); c.height = H;
  x.font = `${bold} ${fs}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`;
  x.fillStyle = bg; const r = 26;
  x.beginPath(); x.moveTo(r, 0); x.arcTo(c.width, 0, c.width, H, r); x.arcTo(c.width, H, 0, H, r); x.arcTo(0, H, 0, 0, r); x.arcTo(0, 0, c.width, 0, r); x.fill();
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => { x.globalAlpha = i ? 0.75 : 1; x.font = `${i ? 600 : bold} ${i ? fs * 0.82 : fs}px "Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif`; x.fillText(l, c.width / 2, pad / 2 + lh * (i + 0.5)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }));
  const k = h * lines.length / (lines.length * 1.0);
  s.scale.set(k * c.width / (H / lines.length), k * lines.length, 1);
  s.renderOrder = 5;
  return s;
}
const dropLabel = (s) => { if (!s) return; if (s.parent) s.parent.remove(s); s.material.map.dispose(); s.material.dispose(); };

/* ───────── 땅, 광장, 하늘, 눈 ───────── */
const R_HOUSE = 13, R_LAMP = 8.2, R_EDGE = 17.5, TREE_R = 2.5;
{
  const g = mesh(new THREE.CircleGeometry(48, 56), lam(0xDCE6F4)); g.rotation.x = -Math.PI / 2; g.name = 'ground';
  const p = mesh(new THREE.CircleGeometry(9.6, 48), lam(0xB9AFA6), 0, 0.01, 0); p.rotation.x = -Math.PI / 2;
  const ring = mesh(new THREE.RingGeometry(9.6, 10.1, 48), lam(0x8E8279), 0, 0.012, 0); ring.rotation.x = -Math.PI / 2;
  for (let i = 0; i < VIL_MAX; i++) { // 광장에서 집까지 가는 눈 치운 길
    const a = angOf(i), path = mesh(new THREE.PlaneGeometry(1.5, 3.4), lam(0xC9C0B6), Math.sin(a) * 10.9, 0.011, Math.cos(a) * 10.9);
    path.rotation.x = -Math.PI / 2; path.rotation.z = a;
  }
  // 별
  const n = 340, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2, r = 70; pos.set([Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.7 + 6, Math.sin(th) * Math.sin(ph) * r], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 2, sizeAttenuation: false, fog: false })));
  const mo = mesh(new THREE.SphereGeometry(2.2, 20, 14), new THREE.MeshBasicMaterial({ color: 0xFFF6D8, fog: false }), -30, 34, -46); mo.name = 'moon';
}
// 내리는 눈 (내 둘레를 따라다닌다)
const SNOW_N = 520, snowPos = new Float32Array(SNOW_N * 3), snowV = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) { snowPos.set([(Math.random() - 0.5) * 44, Math.random() * 18, (Math.random() - 0.5) * 44], i * 3); snowV[i] = 0.6 + Math.random() * 0.9; }
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const flake = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })(); // 둥근 눈송이
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.11, map: flake, transparent: true, opacity: 0.9, depthWrite: false }));
scene.add(snow);

/* ───────── 가운데 큰 트리 ───────── */
const tree = { lit: false };
{
  const g = new THREE.Group(); scene.add(g);
  mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 12), lam(0x6B4630), 0, 0.6, 0, g);
  const layers = [[2.5, 2.6, 1.9], [2.05, 2.3, 3.2], [1.55, 2.0, 4.4], [1.0, 1.7, 5.5]];
  for (const [r, h, y] of layers) { mesh(new THREE.ConeGeometry(r, h, 16), lam(0x2F6B45), 0, y, 0, g); mesh(new THREE.ConeGeometry(r * 0.96, h * 0.25, 16), lam(0xF4F8FF), 0, y + h * 0.36, 0, g); }
  mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.45, 20), lam(0x8C3B2E), 0, 0.22, 0, g); // 트리 받침 (눈 덮인 화분)
  tree.star = mesh(new THREE.OctahedronGeometry(0.42), basic(0x8A7A40), 0, 6.75, 0, g);
  // 전구: 트리를 감고 올라가는 줄
  const N = 90; tree.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), N);
  tree.cols = [0xFF5A4E, 0xFFD25A, 0x6FD3FF, 0x8CF08A, 0xFF8AD8];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { const t = i / N, y = 1.2 + t * 5.0, r = 2.35 * (1 - t) + 0.25, a = t * Math.PI * 13; m4.makeTranslation(Math.sin(a) * r, y, Math.cos(a) * r); tree.bulbs.setMatrixAt(i, m4); }
  g.add(tree.bulbs);
  tree.paint = (k) => { const c = new THREE.Color(); for (let i = 0; i < N; i++) { c.setHex(tree.cols[i % tree.cols.length]).multiplyScalar(k); tree.bulbs.setColorAt(i, c); } tree.bulbs.instanceColor.needsUpdate = true; };
  tree.paint(0.35);
}
function lightTree(on) {
  tree.lit = on;
  tree.paint(on ? 1 : 0.35);
  tree.star.material.color.setHex(on ? 0xFFE27A : 0x8A7A40);
  treeLight.intensity = on ? 4.2 : 2.2;
}

/* ───────── 가로등과 전구 줄 ───────── */
function angOf(i) { return (i / VIL_MAX) * Math.PI * 2 + Math.PI / VIL_MAX; } // 집 자리의 방향 (트리에서 본 각)
{
  const post = lam(0x2B2A33), head = basic(0xFFE3A0), pts = [];
  for (let i = 0; i < VIL_MAX; i++) {
    const a = (i / VIL_MAX) * Math.PI * 2, x = Math.sin(a) * R_LAMP, z = Math.cos(a) * R_LAMP; // 집과 집 사이
    mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.9, 8), post, x, 1.45, z);
    mesh(new THREE.SphereGeometry(0.2, 12, 10), head, x, 3.0, z);
    pts.push([x, 2.75, z]);
  }
  const PER = 11, N = PER * VIL_MAX, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), N);
  const m4 = new THREE.Matrix4(), c = new THREE.Color(), cols = [0xFFE08A, 0xFF7B6B, 0x9BE0FF, 0xFFF4D0];
  let n = 0;
  for (let i = 0; i < VIL_MAX; i++) {
    const a = pts[i], b = pts[(i + 1) % VIL_MAX];
    for (let k = 1; k <= PER; k++) { const t = k / (PER + 1), sag = Math.sin(t * Math.PI) * 0.55; m4.makeTranslation(a[0] + (b[0] - a[0]) * t, a[1] - sag, a[2] + (b[2] - a[2]) * t); bulbs.setMatrixAt(n, m4); bulbs.setColorAt(n, c.setHex(cols[n % cols.length])); n++; }
  }
  scene.add(bulbs);
}

/* ───────── 집 8채 ───────── */
const STYLES = [[0xC8553D, 0x5A2E22], [0x3E7D5E, 0x2B3F33], [0x4F6FB8, 0x2C3558], [0xE3B04B, 0x6B4630], [0x9A6FB0, 0x43305A], [0xE8E1D4, 0x8C3B2E], [0x5FA8A0, 0x2E4E4A], [0xD98A9E, 0x6A3A48]];
const posOf = (i) => { const a = angOf(i); return [Math.sin(a) * R_HOUSE, Math.cos(a) * R_HOUSE]; };
const doorOf = (i) => { const a = angOf(i), r = R_HOUSE - 2.75; return [Math.sin(a) * r, Math.cos(a) * r]; }; // 현관 앞 (서는 자리)
const houses = []; // i → { g, win, lab, sig }
const winOn = new THREE.MeshBasicMaterial({ color: 0xFFD98A }), winOff = new THREE.MeshBasicMaterial({ color: 0x27304F });
function buildHouse(i) {
  const old = houses[i];
  if (old) { scene.remove(old.g); old.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); dropLabel(old.lab); }
  const e = vil.entry(i), g = new THREE.Group(), [x, z] = posOf(i);
  g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); g.userData.slot = i; // 집 앞(+z)이 트리를 본다
  const h = { g, win: [], lab: null, sig: '' };
  if (e) {
    const [wall, roof] = STYLES[e.style % STYLES.length];
    mesh(new THREE.BoxGeometry(3.2, 2.4, 2.8), lam(wall), 0, 1.2, 0, g);
    const r = mesh(new THREE.ConeGeometry(2.75, 1.7, 4), lam(roof), 0, 3.25, 0, g); r.rotation.y = Math.PI / 4; r.scale.set(1.02, 1, 0.9);
    const cap = mesh(new THREE.ConeGeometry(2.0, 0.55, 4), lam(0xF4F8FF), 0, 3.85, 0, g); cap.rotation.y = Math.PI / 4; cap.scale.set(1.02, 1, 0.9);
    mesh(new THREE.BoxGeometry(0.45, 1.0, 0.45), lam(0x7A6A60), 0.9, 3.7, -0.4, g); // 굴뚝
    mesh(new THREE.BoxGeometry(0.78, 1.45, 0.08), lam(0x5A3824), 0, 0.73, 1.42, g); // 현관문
    mesh(new THREE.SphereGeometry(0.05, 8, 6), basic(0xE7B441), 0.27, 0.75, 1.48, g);
    for (const wx of [-1.0, 1.0]) h.win.push(mesh(new THREE.PlaneGeometry(0.62, 0.6), winOff, wx, 1.45, 1.41, g));
    const wreath = mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 14), lam(0x2F6B45), 0, 1.65, 1.47, g); wreath.name = 'wreath';
  } else { // 빈 터: 낮은 울타리와 표지판
    const wood = lam(0x8A6A4A);
    for (let k = -2; k <= 2; k++) { mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, k * 0.75, 0.3, 1.3, g); mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, k * 0.75, 0.3, -1.3, g); }
    mesh(new THREE.BoxGeometry(3.1, 0.08, 0.06), wood, 0, 0.45, 1.3, g); mesh(new THREE.BoxGeometry(3.1, 0.08, 0.06), wood, 0, 0.45, -1.3, g);
    mesh(new THREE.BoxGeometry(0.09, 1.3, 0.09), wood, 0, 0.65, 1.6, g);
    mesh(new THREE.BoxGeometry(1.0, 0.5, 0.06), lam(0xC9A77A), 0, 1.3, 1.62, g);
  }
  const hit = mesh(new THREE.BoxGeometry(3.6, 4.4, 3.6), new THREE.MeshBasicMaterial({ visible: false }), 0, 2.2, 0, g); hit.userData.hit = i; // 누르기 쉬운 크기
  scene.add(g);
  houses[i] = h;
  paintHouse(i);
}
// 접속 상태: 창문 불과 이름표 둘째 줄
function statusOf(i) {
  const e = vil.entry(i);
  if (!e) return { on: false, text: '빈 터', sub: '친구를 초대해요' };
  const own = e.roomId === home.id, w = own ? 'plaza' : sync ? sync.where(e.roomId) : '', has = own || !!vil.snap(e.roomId);
  const name = (e.name || '친구') + '네 집';
  if (own) return { on: true, text: name, sub: '🏠 내 집' };
  if (w === 'home') return { on: true, text: name, sub: '🟢 집에 있어요 · 같이 놀기' };
  if (w === 'plaza') return { on: true, text: name, sub: has ? '🟢 광장에 있어요 · 구경 가능' : '🟢 광장에 있어요' };
  return { on: false, text: name, sub: has ? '💤 자리 비움 · 구경 가능' : '💤 자리 비움' };
}
function paintHouse(i) {
  const h = houses[i]; if (!h) return;
  const s = statusOf(i), sig = JSON.stringify(s);
  if (sig === h.sig) return;
  h.sig = sig;
  for (const w of h.win) w.material = s.on ? winOn : winOff;
  dropLabel(h.lab);
  h.lab = label([s.text, s.sub], { h: 0.5 }); h.lab.position.set(0, vil.entry(i) ? 4.75 : 2.3, 1.2); h.g.add(h.lab);
}
const paintHouses = () => { for (let i = 0; i < VIL_MAX; i++) paintHouse(i); paintList(); };
function rebuildHouses() { for (let i = 0; i < VIL_MAX; i++) { const e = vil.entry(i), h = houses[i], k = e ? e.roomId + e.style : ''; if (!h || h.k !== k) { buildHouse(i); houses[i].k = k; } } paintHouses(); }

/* ───────── 사람들 ───────── */
const me = makeAvatar(look); me.mark(true); scene.add(me.root);
const pos = { x: 2.3, z: 5.6, tx: null, tz: null, enter: -1 }; // 처음에는 가로등 사이, 트리 앞 // tx·tz = 걸어가는 곳, enter = 다 가면 들어갈 집
if (back && Number.isInteger(back.slot) && back.slot >= 0 && back.slot < VIL_MAX) { [pos.x, pos.z] = doorOf(back.slot); me.turnTo(-pos.x, -pos.z); }
me.root.position.set(pos.x, 0, pos.z); me.root.rotation.y = me.face;
const others = new Map(); // id → { A, x, z, tx, tz, tag, bub, bubT, emo, emoT, look }
const free = (x, z) => {
  const r = Math.hypot(x, z);
  if (r < TREE_R + 0.5 || r > R_EDGE) return false;
  for (let i = 0; i < VIL_MAX; i++) { const [hx, hz] = posOf(i); if (Math.hypot(x - hx, z - hz) < 2.25) return false; }
  return true;
};
function syncPeople() {
  if (!sync) return;
  const seen = new Set();
  for (const [id, p] of sync.people) {
    if (!p || p.where !== 'plaza') continue; // 자기 집에 있는 사람은 광장에 그리지 않는다
    seen.add(id);
    let o = others.get(id);
    const lk = cleanLook(p.look || DEFAULT_LOOK), x = Number.isFinite(p.x) ? p.x : 0, z = Number.isFinite(p.z) ? p.z : 6;
    if (!o) { o = { A: makeAvatar(lk), x, z, tx: x, tz: z, tag: null, bub: null, bubT: 0, emo: null, emoT: 0, name: '' }; o.A.root.position.set(x, 0, z); scene.add(o.A.root); others.set(id, o); }
    else if (JSON.stringify(o.A.look) !== JSON.stringify(lk)) o.A.setLook(lk);
    const name = clean(p.name, 12) || '친구';
    if (name !== o.name) { o.name = name; dropLabel(o.tag); o.tag = label(name, { h: 0.34, bg: 'rgba(20,14,28,.72)', fg: '#FFF4E0' }); o.tag.position.set(0, 1.75, 0); o.A.root.add(o.tag); }
  }
  for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o.A.root); dropLabel(o.tag); dropLabel(o.bub); dropLabel(o.emo); others.delete(id); }
  const n = others.size + 1;
  $('online').textContent = n > 1 ? `광장 ${n}명` : '혼자';
  $('online').dataset.m = n > 1 ? 'on' : 'off';
  paintHouses();
}
const meO = { A: me, name: myName || '나', bub: null, bubT: 0, emo: null, emoT: 0 };
const whoOf = (id) => (id === 'me' ? meO : others.get(id));
function bubble(id, text) {
  const o = whoOf(id); if (!o) return;
  dropLabel(o.bub); o.bub = label(text, { h: 0.38 }); o.bub.position.set(0, 2.2, 0); o.A.root.add(o.bub); o.bubT = 4.5;
}
function emote(id, a) {
  const o = whoOf(id), act = ACTS.find((x) => x.id === a); if (!o || !act) return;
  o.A.act(a);
  dropLabel(o.emo); o.emo = label(act.icon, { h: 0.6, bg: 'rgba(0,0,0,0)' }); o.emo.position.set(0.55, 1.9, 0); o.A.root.add(o.emo); o.emoT = act.sec;
}

/* ───────── 연결 ───────── */
let sync = null, joinT = 0, gotRoster = false;
const meP = () => ({ slot: vil.slotOf(home.id), roomId: home.id, name: myName, look, where: 'plaza', x: Math.round(pos.x * 100) / 100, z: Math.round(pos.z * 100) / 100 });
function connect() {
  if (sync) sync.close();
  sync = vilSync(vil, {
    net: NET, vid: vil.id, me: meP, own: () => (member ? ownSnap() : null),
    people: () => syncPeople(),
    roster() {
      gotRoster = true;
      if (member && vil.slotOf(home.id) < 0) { // 같은 칸을 먼저 잡은 집이 있어 밀려났다: 빈 칸을 다시 찾는다
        if (vil.register({ roomId: home.id, key: home.key, name: myName, look }) < 0) return showFull();
        sync.roster(); sync.hello();
      }
      rebuildHouses();
      if (joining) tryJoin();
    },
    snap: () => paintHouses(),
    msg: onMsg,
    up() { if (joining) { clearTimeout(joinT); joinT = setTimeout(tryJoin, JOIN_WAIT); } },
    full() { toast('광장에 사람이 너무 많아요. 잠시 뒤에 다시 와 주세요'); },
  });
}
// 링크로 처음 왔다: 명단을 받았거나 아무도 없으면 빈 칸에 내 집을 적는다. 8채가 다 찼으면 들어가지 않는다
function tryJoin() {
  if (!joining) return;
  clearTimeout(joinT);
  const i = vil.register({ roomId: home.id, key: home.key, name: myName, look });
  if (i < 0) { if (gotRoster || vil.count >= VIL_MAX) showFull(); return; }
  joining = false; member = true; vil.commit();
  history.replaceState(null, '', location.pathname + location.search + '#vil=' + vil.id);
  rebuildHouses();
  toast(`마을에 들어왔어요! ${i + 1}번 자리에 내 집이 생겼어요 🏡`);
  if (sync) { sync.roster(); sync.hello(); sync.pushOwn(); }
}
function showFull() {
  joining = false; member = false; full = true;
  if (sync) { sync.close(); sync = null; }
  $('fullP').hidden = false;
}
function onMsg(m, from) {
  const o = others.get(from);
  if (m.t === 'pos' && o && Number.isFinite(m.x) && Number.isFinite(m.z)) { o.tx = m.x; o.tz = m.z; const p = sync.people.get(from); if (p) { p.x = m.x; p.z = m.z; } }
  else if (m.t === 'say' && typeof m.text === 'string') { const t = clean(m.text, 60); if (t) { bubble(from, t); logLine(o ? o.name : '친구', t); } }
  else if (m.t === 'emo') emote(from, m.a);
  else if (m.t === 'fx' && FX[m.k]) FX[m.k](false);
}
let posT = 0, lastSent = '';
function sendPos(force) { if (!sync) return; const k = `${pos.x.toFixed(2)},${pos.z.toFixed(2)}`; if (!force && k === lastSent) return; lastSent = k; sync.send({ t: 'pos', x: Math.round(pos.x * 100) / 100, z: Math.round(pos.z * 100) / 100 }); }

/* ───────── 집 오가기 ───────── */
// 그 집으로 간다. 주인이 집에 있으면 같이 노는 링크로, 없으면 마지막 사본을 구경 전용으로
function enter(i) {
  const e = vil.entry(i);
  if (!e) { toast('아직 빈 터예요. 마을 초대 링크로 친구를 불러 주세요'); return false; }
  const own = e.roomId === home.id, w = own ? '' : sync ? sync.where(e.roomId) : '';
  let hash;
  if (own) hash = '#r=' + home.id + '-' + home.key;
  else if (w === 'home') hash = e.key ? '#r=' + e.roomId + '-' + e.key : '#v=' + e.roomId;
  else {
    if (!vil.snap(e.roomId)) { toast('아직 집 정보를 받아오지 못했어요. 주인이 한 번 접속하면 구경할 수 있어요'); return false; }
    hash = '#v=' + e.roomId;
  }
  ss.set(key('vgo'), { vid: vil.id, slot: i, id: own ? home.id : e.roomId, off: !own && w !== 'home' ? 1 : 0, name: e.name || '' });
  leave('./' + location.search + hash);
  return true;
}
let leaving = false;
function leave(url) { if (leaving) return; leaving = true; if (sync) sync.close(); setTimeout(() => { location.href = url; }, 150); }
$('homeBtn').addEventListener('click', () => { if (member) enter(vil.slotOf(home.id)); else leave('./' + location.search + '#r=' + home.id + '-' + home.key); });
for (const id of ['introHome', 'fullHome']) $(id).addEventListener('click', () => leave('./' + location.search + '#r=' + home.id + '-' + home.key));
function makeVillage() {
  vil.use(rnd(10)); full = false; joining = false;
  vil.register({ roomId: home.id, key: home.key, name: myName, look }); vil.commit(); member = true;
  history.replaceState(null, '', location.pathname + location.search + '#vil=' + vil.id);
  $('introP').hidden = true; $('fullP').hidden = true;
  rebuildHouses(); connect();
  toast('새 마을을 만들었어요! "집들"에서 초대 링크를 보내 보세요 🏘️');
}
$('mkVil').addEventListener('click', makeVillage); $('fullNew').addEventListener('click', makeVillage);

/* ───────── 화면 아래 판 ───────── */
let panel = '';
function setPanel(k) {
  panel = panel === k ? '' : k;
  for (const [id, m] of [['chatP', 'chat'], ['emoP', 'emo'], ['listP', 'list']]) $(id).hidden = panel !== m;
  for (const b of document.querySelectorAll('#tabs button[data-m]')) b.setAttribute('aria-pressed', String(b.dataset.m === panel));
  if (panel === 'list') paintList();
}
for (const b of document.querySelectorAll('#tabs button[data-m]')) b.addEventListener('click', () => setPanel(b.dataset.m));
for (const b of document.querySelectorAll('#tabs button[data-fx]')) b.addEventListener('click', () => { if (FX[b.dataset.fx](true) && sync) sync.send({ t: 'fx', k: b.dataset.fx }); });
function paintList() {
  const box = $('houseList'); if (!box) return;
  box.textContent = '';
  $('listCount').textContent = `${vil.count}/${VIL_MAX}채`;
  for (let i = 0; i < VIL_MAX; i++) {
    const s = statusOf(i), r = document.createElement('div'); r.className = 'hs' + (vil.entry(i) ? '' : ' empty');
    const t = document.createElement('div'); t.className = 'hint'; t.textContent = `${i + 1}. ${s.text}`;
    const sm = document.createElement('small'); sm.textContent = s.sub; t.appendChild(sm); r.appendChild(t);
    if (vil.entry(i)) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn main'; b.textContent = '가기'; b.dataset.slot = i; b.addEventListener('click', () => enter(i)); r.appendChild(b); }
    box.appendChild(r);
  }
}
const inviteUrl = () => location.origin + location.pathname.replace(/village\.html$/, '') + '#vil=' + vil.id;
$('invite').addEventListener('click', async () => {
  const url = inviteUrl(), text = '우리 크리스마스 마을에 집 지으러 와 🏘️🎄';
  try { if (navigator.share) { await navigator.share({ title: '우리 마을', text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('마을 링크를 복사했어요. 친구에게 보내 주세요'); return; } catch (_) { /* 아래로 */ }
  $('vilUrlRow').hidden = false; $('vilUrl').value = url;
});
$('vilUrl').addEventListener('focus', (e) => e.target.select());
// 채팅
function logLine(who, text) {
  const log = $('chatLog'), none = log.querySelector('.none'); if (none) none.remove();
  const d = document.createElement('div'); d.className = 'ln'; const b = document.createElement('b'); b.textContent = who; d.append(b, document.createTextNode(text)); log.appendChild(d);
  while (log.children.length > 40) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = clean($('chatIn').value, 60); if (!t) return;
  $('chatIn').value = ''; bubble('me', t); logLine(myName || '나', t);
  if (sync) sync.send({ t: 'say', text: t });
});
// 표정과 행동
for (const a of ACTS.filter((x) => x.id !== 'eat')) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = a.icon; b.setAttribute('aria-label', a.name);
  b.addEventListener('click', () => { emote('me', a.id); if (sync) sync.send({ t: 'emo', a: a.id }); });
  $('emoList').appendChild(b);
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

/* ───────── 광장 행사: 점등식 · 불꽃놀이 · 단체 사진 ───────── */
let busy = false;
function countdown(n, end, word) {
  busy = true;
  const c = $('count'); let k = n;
  const tick = () => {
    if (k > 0) { c.className = ''; c.textContent = String(k--); setTimeout(tick, 800); return; }
    c.className = 'word'; c.textContent = word || '';
    end();
    setTimeout(() => { c.textContent = ''; busy = false; }, word ? 1200 : 0);
  };
  tick();
}
const bursts = [];
function burst(x, y, z) {
  const N = 70, p = new Float32Array(N * 3), v = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = 3 + Math.random() * 2; p.set([x, y, z], i * 3); v.set([Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s, Math.sin(ph) * Math.sin(th) * s], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.PointsMaterial({ color: new THREE.Color().setHSL(Math.random(), 0.9, 0.62), size: 0.32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(g, m); scene.add(pts);
  bursts.push({ pts, v, t: 0 });
}
const FX = {
  // 점등식: 셋을 세고 트리에 불이 들어온다
  light(mine) { if (busy) return false; countdown(3, () => { lightTree(true); toast(mine ? '🎄 점등! 모두의 트리에 불이 켜졌어요' : '🎄 누군가 점등식을 했어요!'); }, '점등!'); return true; },
  // 불꽃놀이: 트리 위로 여러 번 터진다
  fire() { for (let k = 0; k < 9; k++) setTimeout(() => burst((Math.random() - 0.5) * 9, 9 + Math.random() * 5, (Math.random() - 0.5) * 9), k * 420); return true; },
  // 단체 사진: 셋을 세고 찰칵
  photo() {
    if (busy) return false;
    countdown(3, () => {
      $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on');
      renderer.render(scene, camera);
      let url = ''; try { url = renderer.domElement.toDataURL('image/png'); } catch (_) { /* 무시 */ }
      if (url) { $('photoImg').src = url; $('photoSave').href = url; $('photoP').hidden = false; }
    }, '');
    return true;
  },
};
$('photoClose').addEventListener('click', () => { $('photoP').hidden = true; });

/* ───────── 걷기: 바닥·집 누르기, 방향키 ───────── */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { down = null; return; }
  down = null; tap(e.clientX, e.clientY);
});
function tap(cx, cy) {
  if (full || !member) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(houses.map((h) => h.g), true).find((x) => x.object.userData.hit !== undefined);
  if (hit) { const i = hit.object.userData.hit; if (!vil.entry(i)) { toast('아직 빈 터예요. 마을 초대 링크로 친구를 불러 주세요'); return; } walkTo(...doorOf(i), i); return; }
  const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(floor, p)) return;
  walkTo(p.x, p.z, -1);
}
function walkTo(x, z, enterSlot) {
  const r = Math.hypot(x, z); if (r > R_EDGE) { x *= R_EDGE / r; z *= R_EDGE / r; }
  pos.tx = x; pos.tz = z; pos.enter = enterSlot;
}
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { keys.add(k); pos.tx = null; e.preventDefault(); }
  if ((k === ' ' || k === 'enter') && near >= 0) { e.preventDefault(); enter(near); }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
let near = -1; // 현관 앞에 서 있는 집
$('act').addEventListener('click', () => { if (near >= 0) enter(near); });

/* ───────── 그리기 ───────── */
function measure() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 58 : 46; camera.updateProjectionMatrix();
}
addEventListener('resize', measure);
measure();
const camAt = new THREE.Vector3(pos.x, 0, pos.z);
let frames = 0, last = performance.now(), twk = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  // 나
  let mx = 0, mz = 0;
  if (keys.has('arrowup') || keys.has('w')) mz -= 1; if (keys.has('arrowdown') || keys.has('s')) mz += 1;
  if (keys.has('arrowleft') || keys.has('a')) mx -= 1; if (keys.has('arrowright') || keys.has('d')) mx += 1;
  let moved = false;
  if (!mx && !mz && pos.tx !== null) { const dx = pos.tx - pos.x, dz = pos.tz - pos.z, d = Math.hypot(dx, dz); if (d < 0.05) { pos.tx = null; if (pos.enter >= 0) { const i = pos.enter; pos.enter = -1; enter(i); } } else { mx = dx / d; mz = dz / d; if (d < 3.2 * dt) { mx *= d / (3.2 * dt); mz *= d / (3.2 * dt); } } }
  if (mx || mz) {
    const l = Math.hypot(mx, mz), s = Math.min(1, l) * 3.2 * dt, nx = pos.x + (mx / l) * s, nz = pos.z + (mz / l) * s;
    if (free(nx, nz)) { pos.x = nx; pos.z = nz; moved = true; }
    else if (free(nx, pos.z)) { pos.x = nx; moved = true; } else if (free(pos.x, nz)) { pos.z = nz; moved = true; }
    else { pos.tx = null; if (pos.enter >= 0) { const i = pos.enter; pos.enter = -1; const [dx, dz] = doorOf(i); if (Math.hypot(dx - pos.x, dz - pos.z) < 1.6) enter(i); } }
    me.turnTo(mx, mz);
  }
  me.root.position.set(pos.x, 0, pos.z); me.animate(dt, moved);
  posT -= dt; if (posT <= 0) { posT = 0.12; sendPos(false); }
  // 현관 앞인지
  let n = -1; for (let i = 0; i < VIL_MAX; i++) { if (!vil.entry(i)) continue; const [dx, dz] = doorOf(i); if (Math.hypot(dx - pos.x, dz - pos.z) < 1.7) n = i; }
  if (n !== near) { near = n; const b = $('act'); b.hidden = n < 0 || !member; if (n >= 0) { const e = vil.entry(n); b.textContent = e.roomId === home.id ? '🚪 내 집 들어가기' : `🚪 ${e.name || '친구'}네 집 들어가기`; } }
  // 다른 사람들: 받은 자리로 걸어간다
  for (const o of others.values()) {
    const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz);
    let mv = false;
    if (d > 8) { o.x = o.tx; o.z = o.tz; } else if (d > 0.03) { const s = Math.min(d, 3.6 * dt); o.x += dx / d * s; o.z += dz / d * s; o.A.turnTo(dx, dz); mv = true; }
    o.A.root.position.set(o.x, 0, o.z); o.A.animate(dt, mv);
    if (o.bub && (o.bubT -= dt) <= 0) { dropLabel(o.bub); o.bub = null; }
    if (o.emo && (o.emoT -= dt) <= 0) { dropLabel(o.emo); o.emo = null; }
  }
  const mo = whoOf('me');
  if (mo.bub && (mo.bubT -= dt) <= 0) { dropLabel(mo.bub); mo.bub = null; }
  if (mo.emo && (mo.emoT -= dt) <= 0) { dropLabel(mo.emo); mo.emo = null; }
  // 눈
  const P = snowGeo.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) { P[i * 3 + 1] -= snowV[i] * dt; P[i * 3] += Math.sin(now / 1300 + i) * 0.12 * dt; if (P[i * 3 + 1] < 0) P[i * 3 + 1] += 18; }
  snowGeo.attributes.position.needsUpdate = true;
  snow.position.set(Math.round(pos.x / 4) * 4, 0, Math.round(pos.z / 4) * 4);
  // 불꽃
  for (let k = bursts.length - 1; k >= 0; k--) {
    const b = bursts[k], a = b.pts.geometry.attributes.position.array; b.t += dt;
    for (let i = 0; i < a.length; i += 3) { b.v[i + 1] -= 3.2 * dt; a[i] += b.v[i] * dt; a[i + 1] += b.v[i + 1] * dt; a[i + 2] += b.v[i + 2] * dt; }
    b.pts.geometry.attributes.position.needsUpdate = true; b.pts.material.opacity = Math.max(0, 1 - b.t / 1.8);
    if (b.t > 1.8) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(k, 1); }
  }
  // 불 켜진 트리의 전구는 천천히 반짝인다
  if (tree.lit && (twk += dt) > 0.6) { twk = 0; tree.cols.push(tree.cols.shift()); tree.paint(1); }
  if (tree.lit) tree.star.rotation.y += dt * 0.8;
  // 카메라: 나를 비스듬히 위에서 따라간다
  camAt.lerp(new THREE.Vector3(pos.x * 0.85, 0, pos.z * 0.85), Math.min(1, dt * 4));
  const far = innerWidth < innerHeight ? 1.25 : 1;
  camera.position.set(camAt.x, 9.5 * far, camAt.z + 12 * far); camera.lookAt(camAt.x, 1.2, camAt.z);
  renderer.render(scene, camera);
  frames++;
}

/* ───────── 시작 ───────── */
rebuildHouses();
if (!vil.id) $('introP').hidden = false;
else {
  if (member) { vil.register({ roomId: home.id, key: home.key, name: myName, look }); rebuildHouses(); }
  history.replaceState(null, '', location.pathname + location.search + '#vil=' + vil.id);
  connect();
  if (joining) joinT = setTimeout(tryJoin, JOIN_WAIT + 800); // 아무도 없으면 기다리다 내 자리를 잡는다
}
addEventListener('hashchange', () => location.reload());
requestAnimationFrame(frame);
{ const l = $('loading'); l.classList.add('done'); setTimeout(() => l.remove(), 500); }

// 자동 검사가 쓰는 창구
window.__vil = {
  get id() { return vil.id; }, get member() { return member; }, get full() { return full; }, get joining() { return joining; },
  get slots() { return vil.slots; }, get mySlot() { return vil.slotOf(home.id); }, get home() { return { ...home }; }, get frames() { return frames; },
  get people() { return sync ? [...sync.people.values()] : []; }, get shown() { return others.size; }, get pos() { return { x: pos.x, z: pos.z }; }, get near() { return near; },
  get snaps() { return vil.index; }, get lit() { return tree.lit; }, get houses() { return houses.map((h, i) => ({ i, ...statusOf(i), win: !!h && h.win.length > 0 && h.win[0].material === winOn })); },
  where: (id) => (sync ? sync.where(id) : ''), enter, doorOf, walkTo, tap, fx: (k) => FX[k](true),
  // 검사용: 가짜 이웃집 n 채를 명단에 더하고 알린다 (8채 제한 검사)
  fake(n) { for (let k = 0; k < n; k++) vil.register({ roomId: 'fake' + rnd(8), key: rnd(6), name: '이웃' + (k + 1) }); rebuildHouses(); if (sync) sync.roster(); return vil.count; },
};
