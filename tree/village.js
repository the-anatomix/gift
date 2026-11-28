// 놀자방 · 우리 마을 광장
// 친구들의 집 8채가 눈 덮인 광장 둘레에 모여 있다. 가운데에는 다 같이 꾸미는 큰 크리스마스 트리(장식·전구·별·소원 쪽지), 둘레에는 가로등과 전구 줄.
// 광장 놀이: 표정·채팅·눈싸움·오로라 밤하늘·산타 썰매·화려한 점등식(암전→순차 점등·황금 글로우·캐럴→다단 폭죽 자동 발사)·단체 사진.
// 집에서 가져온 것: 👁 1인칭으로 보기(조이스틱), ⛄ 눈사람 세우기(광장에 남는다), 🎁 선물 찾기(광장 곳곳의 선물을 같이 줍기).
import { THREE } from './kit.js';
import { makeAvatar, cleanLook, DEFAULT_LOOK, ACTS } from './avatar.js';
import { makeHood } from './hood.js';
import { makeVil, vilSync, VIL_MAX, PTREE_MAX, WISH_MAX, SNOWMAN_MAX, rnd } from './vil.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const NET = Q.get('net') === 'bc' ? 'bc' : 'peer';
const JOIN_WAIT = parseInt(Q.get('jw'), 10) > 0 ? parseInt(Q.get('jw'), 10) : 2500;
const NS = (Q.get('ns') || '').replace(/[^a-z0-9]/g, '').slice(0, 8);
const key = (k) => 'nolja-tree-' + k + (NS ? '.' + NS : '');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 무시 */ } },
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
if (!hood.home) hood.setHome(rnd(10), rnd(6), false);
const home = hood.home;
function ownState() {
  const a = store.get(key('room') + '-' + home.id), b = store.get(key('room'));
  return (hood.home && hood.home.open ? a || b : b || a) || null;
}
const ownSnap = () => { const st = ownState(); return st ? vil.putOwn(home.id, st, myName) : null; };

/* ───────── 어느 마을인지 ───────── */
let member = false, joining = false, full = false;
{
  const m = /^#vil=([a-z0-9]{6,20})$/.exec(location.hash);
  if (m && !(vil.id === m[1] && vil.slotOf(home.id) >= 0 && vil.saved())) { vil.use(m[1], true); joining = true; }
  else if (vil.id) { member = vil.slotOf(home.id) >= 0; joining = !member; }
}
const back = ss.get(key('vgo'));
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
scene.fog = new THREE.Fog(0x0D1530, 26, 62);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
const hemi = new THREE.HemisphereLight(0x8C9CD8, 0x2A2440, 1.15); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xC8D4FF, 0.75); moon.position.set(-12, 22, 8); scene.add(moon);
const treeLight = new THREE.PointLight(0xFFC27A, 2.2, 26, 1.3); treeLight.position.set(0, 4.2, 0); scene.add(treeLight);
const skyFlash = new THREE.PointLight(0xFFE5A0, 0, 45, 1.2); skyFlash.position.set(0, 14, 0); scene.add(skyFlash);

const lam = (hex) => new THREE.MeshLambertMaterial({ color: hex });
const basic = (hex) => new THREE.MeshBasicMaterial({ color: hex });
const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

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

/* ───────── 땅, 광장, 하늘, 오로라, 눈 ───────── */
const R_HOUSE = 13, R_LAMP = 8.2, R_EDGE = 17.5, TREE_R = 2.5;
function angOf(i) { return (i / VIL_MAX) * Math.PI * 2 + Math.PI / VIL_MAX; }
let auroraRibbon = null;
{
  const g = mesh(new THREE.CircleGeometry(48, 56), lam(0xDCE6F4)); g.rotation.x = -Math.PI / 2; g.name = 'ground';
  const p = mesh(new THREE.CircleGeometry(9.6, 48), lam(0xB9AFA6), 0, 0.01, 0); p.rotation.x = -Math.PI / 2;
  const ring = mesh(new THREE.RingGeometry(9.6, 10.1, 48), lam(0x8E8279), 0, 0.012, 0); ring.rotation.x = -Math.PI / 2;
  for (let i = 0; i < VIL_MAX; i++) {
    const a = angOf(i), path = mesh(new THREE.PlaneGeometry(1.5, 3.4), lam(0xC9C0B6), Math.sin(a) * 10.9, 0.011, Math.cos(a) * 10.9);
    path.rotation.x = -Math.PI / 2; path.rotation.z = a;
  }
  const n = 340, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.2, r = 70; pos.set([Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.7 + 6, Math.sin(th) * Math.sin(ph) * r], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 2, sizeAttenuation: false, fog: false })));
  const mo = mesh(new THREE.SphereGeometry(2.2, 20, 14), new THREE.MeshBasicMaterial({ color: 0xFFF6D8, fog: false }), -30, 34, -46); mo.name = 'moon';
  // 밤하늘 오로라 커튼
  const ac = document.createElement('canvas'); ac.width = 256; ac.height = 128;
  const ax = ac.getContext('2d'), ag = ax.createLinearGradient(0, 0, 0, 128);
  ag.addColorStop(0, 'rgba(130,110,255,0)'); ag.addColorStop(0.35, 'rgba(130,110,255,0.38)'); ag.addColorStop(0.7, 'rgba(72,240,185,0.52)'); ag.addColorStop(1, 'rgba(72,240,185,0)');
  ax.fillStyle = ag; ax.fillRect(0, 0, 256, 128);
  const atex = new THREE.CanvasTexture(ac); atex.colorSpace = THREE.SRGBColorSpace;
  const ageo = new THREE.CylinderGeometry(38, 42, 13, 36, 1, true, Math.PI * 0.65, Math.PI * 0.85);
  auroraRibbon = new THREE.Mesh(ageo, new THREE.MeshBasicMaterial({ map: atex, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  auroraRibbon.position.set(0, 22, -6);
  scene.add(auroraRibbon);
}
const SNOW_N = 520, snowPos = new Float32Array(SNOW_N * 3), snowV = new Float32Array(SNOW_N);
for (let i = 0; i < SNOW_N; i++) { snowPos.set([(Math.random() - 0.5) * 44, Math.random() * 18, (Math.random() - 0.5) * 44], i * 3); snowV[i] = 0.6 + Math.random() * 0.9; }
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const flake = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.11, map: flake, transparent: true, opacity: 0.9, depthWrite: false }));
scene.add(snow);

/* ───────── 가운데 큰 트리 (꾸미기 · 전구 테마 · 별 · 소원 쪽지 · 점등 연출) ───────── */
const LIGHT_PAL = {
  multi: [0xFF5A4E, 0xFFD25A, 0x6FD3FF, 0x8CF08A, 0xFF8AD8],
  warm: [0xFFE39A, 0xFFC857, 0xFFF2C6, 0xFFB347, 0xFFE8A3],
  ice: [0x9EE7FF, 0x6FB6FF, 0xE6F7FF, 0xA8C5FF, 0x5CE1E6],
  twinkle: [0xFFE680, 0xFF7B7B, 0x8AE6FF, 0xFFF8DC, 0xFFB0E8],
  wave: [0xFF5A4E, 0xFFAA44, 0xFFE259, 0x6EEB83, 0x6FD3FF, 0xC084FC],
};
const STAR_COL = { gold: [0xFFE27A, 0x8A7A40], silver: [0xEEF4FF, 0x7A8496], ruby: [0xFF6B7B, 0x7A2B36], ice: [0x9BE8FF, 0x3D6E82] };
const ORN_DEF = [
  { k: 'ballR', icon: '🔴', name: '빨강' },
  { k: 'ballG', icon: '🟡', name: '금빛' },
  { k: 'ballB', icon: '🔵', name: '파랑' },
  { k: 'ballP', icon: '🟣', name: '보라' },
  { k: 'star', icon: '⭐', name: '별' },
  { k: 'bell', icon: '🔔', name: '종' },
  { k: 'candy', icon: '🍬', name: '사탕' },
  { k: 'ribbon', icon: '🎀', name: '리본' },
  { k: 'snow', icon: '❄️', name: '눈꽃' },
  { k: 'gift', icon: '🎁', name: '선물' },
];
const LIGHT_DEF = [
  { id: 'multi', label: '🌈 알록달록' },
  { id: 'warm', label: '✨ 금빛' },
  { id: 'ice', label: '❄️ 얼음' },
  { id: 'twinkle', label: '💫 반짝임' },
  { id: 'wave', label: '🌊 파도' },
];
const STAR_DEF = [
  { id: 'gold', label: '⭐ 금별' },
  { id: 'silver', label: '🌟 은별' },
  { id: 'ruby', label: '❤️ 루비별' },
  { id: 'ice', label: '💎 얼음별' },
];

const treeRAt = (y) => Math.max(0.32, 2.45 * (1 - (y - 1.0) / 5.4) + 0.16);
const tree = { lit: false, lights: 'multi', star: 'gold', aurora: true, cascade: 1 };
const treeGroup = new THREE.Group(); scene.add(treeGroup);
const ornGroup = new THREE.Group(); treeGroup.add(ornGroup);
const wishGroup = new THREE.Group(); treeGroup.add(wishGroup);
let treeHit = null, halo = null;
{
  mesh(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 12), lam(0x6B4630), 0, 0.6, 0, treeGroup);
  const layers = [[2.5, 2.6, 1.9], [2.05, 2.3, 3.2], [1.55, 2.0, 4.4], [1.0, 1.7, 5.5]];
  for (const [r, h, y] of layers) { mesh(new THREE.ConeGeometry(r, h, 16), lam(0x2F6B45), 0, y, 0, treeGroup); mesh(new THREE.ConeGeometry(r * 0.96, h * 0.25, 16), lam(0xF4F8FF), 0, y + h * 0.36, 0, treeGroup); }
  mesh(new THREE.CylinderGeometry(2.9, 3.1, 0.45, 20), lam(0x8C3B2E), 0, 0.22, 0, treeGroup);
  tree.starMesh = mesh(new THREE.OctahedronGeometry(0.45), basic(0x8A7A40), 0, 6.75, 0, treeGroup);
  halo = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.2, 32), new THREE.MeshBasicMaterial({ color: 0xFFE28A, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.rotation.x = -Math.PI / 2; halo.position.y = 0.6; treeGroup.add(halo);
  treeHit = mesh(new THREE.CylinderGeometry(0.35, 2.55, 5.2, 16), new THREE.MeshBasicMaterial({ visible: false }), 0, 3.6, 0, treeGroup);
  treeHit.userData.treeHit = true;
  const N = 90;
  tree.N = N;
  tree.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), N);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < N; i++) { const t = i / N, y = 1.2 + t * 5.0, r = 2.35 * (1 - t) + 0.25, a = t * Math.PI * 13; m4.makeTranslation(Math.sin(a) * r, y, Math.cos(a) * r); tree.bulbs.setMatrixAt(i, m4); }
  treeGroup.add(tree.bulbs);
}

const tmpC = new THREE.Color();
function paintTreeBulbs(tSec = 0) {
  const pal = LIGHT_PAL[tree.lights] || LIGHT_PAL.multi;
  const N = tree.N;
  for (let i = 0; i < N; i++) {
    const frac = i / N;
    let k = tree.lit ? 1 : 0.3;
    if (tree.lit && tree.cascade < 1) k = frac <= tree.cascade ? 1.25 : 0.15;
    else if (tree.lit && tree.lights === 'twinkle') k = 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(tSec * 5.5 + i * 1.7));
    else if (tree.lit && tree.lights === 'wave') k = 0.45 + 0.75 * (0.5 + 0.5 * Math.sin(tSec * 4.2 - frac * 14));
    const idx = (i + (tree.lit ? Math.floor(tSec * 1.6) : 0)) % pal.length;
    tmpC.setHex(pal[idx]).multiplyScalar(k);
    tree.bulbs.setColorAt(i, tmpC);
  }
  tree.bulbs.instanceColor.needsUpdate = true;
}

function makeOrnMesh(k) {
  const g = new THREE.Group();
  if (k === 'ballR' || k === 'ballG' || k === 'ballB' || k === 'ballP') {
    const hex = k === 'ballR' ? 0xE63946 : k === 'ballG' ? 0xFFD166 : k === 'ballB' ? 0x4EA8DE : 0xB565F2;
    mesh(new THREE.SphereGeometry(0.16, 10, 8), basic(hex), 0, 0, 0, g);
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6), basic(0xFFE599), 0, 0.16, 0, g);
  } else if (k === 'star') {
    mesh(new THREE.OctahedronGeometry(0.18), basic(0xFFE066), 0, 0, 0, g);
  } else if (k === 'bell') {
    mesh(new THREE.ConeGeometry(0.14, 0.24, 10), basic(0xF5C242), 0, 0, 0, g);
    mesh(new THREE.SphereGeometry(0.05, 6, 6), basic(0xFFF3B0), 0, -0.12, 0, g);
  } else if (k === 'candy') {
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 8), basic(0xFF4D6D), 0, 0, 0, g).rotation.z = 0.25;
    mesh(new THREE.TorusGeometry(0.06, 0.025, 6, 10), basic(0xFFFFFF), 0, 0.06, 0, g);
  } else if (k === 'ribbon') {
    mesh(new THREE.BoxGeometry(0.28, 0.12, 0.08), basic(0xE63946), 0, 0, 0, g);
    mesh(new THREE.SphereGeometry(0.06, 6, 6), basic(0xFFD166), 0, 0, 0.04, g);
  } else if (k === 'snow') {
    mesh(new THREE.OctahedronGeometry(0.16), basic(0xD8F3FF), 0, 0, 0, g);
  } else {
    mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), basic(0xE05A47), 0, 0, 0, g);
    mesh(new THREE.BoxGeometry(0.24, 0.05, 0.24), basic(0xFFE082), 0, 0, 0, g);
  }
  return g;
}

function renderPlazaTree() {
  const t = vil.tree;
  tree.lit = t.lit;
  tree.lights = t.lights;
  tree.star = t.star;
  tree.aurora = t.aurora !== false;
  if (auroraRibbon) auroraRibbon.visible = tree.aurora;
  const sc = STAR_COL[tree.star] || STAR_COL.gold;
  tree.starMesh.material.color.setHex(tree.lit ? sc[0] : sc[1]);
  if (!ceremony) treeLight.intensity = tree.lit ? 4.4 : 2.2;
  paintTreeBulbs(performance.now() / 1000);
  while (ornGroup.children.length) {
    const c = ornGroup.children.pop();
    c.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  for (const o of t.orns) {
    const m = makeOrnMesh(o.k);
    const r = treeRAt(o.y) + 0.08;
    m.position.set(Math.sin(o.a) * r, o.y, Math.cos(o.a) * r);
    m.rotation.y = o.a;
    ornGroup.add(m);
  }
  // 소원 쪽지 금빛 태그를 트리 둘레에 매달기
  while (wishGroup.children.length) {
    const c = wishGroup.children.pop();
    if (c.geometry) c.geometry.dispose();
    if (c.material) c.material.dispose();
  }
  t.wishes.forEach((w, idx) => {
    const a = (idx * 2.39996) % (Math.PI * 2), y = 1.6 + (idx % 6) * 0.52, r = treeRAt(y) + 0.14;
    const tag = mesh(new THREE.BoxGeometry(0.18, 0.24, 0.025), basic(0xFFF3C4), Math.sin(a) * r, y, Math.cos(a) * r, wishGroup);
    tag.rotation.y = a; tag.rotation.z = ((idx % 3) - 1) * 0.14;
  });
  const cnt = $('ornCount'); if (cnt) cnt.textContent = `${t.orns.length}/${PTREE_MAX}`;
  const wl = $('wishLog');
  if (wl) {
    wl.textContent = '';
    if (!t.wishes.length) {
      const n = document.createElement('div'); n.className = 'none'; n.textContent = '트리에 소원 쪽지를 달아 보세요 ✨'; wl.appendChild(n);
    } else {
      for (const w of t.wishes.slice(-12).reverse()) {
        const d = document.createElement('div'); d.className = 'ln';
        const b = document.createElement('b'); b.textContent = `🌟 ${w.by}`;
        d.append(b, document.createTextNode(w.text));
        wl.appendChild(d);
      }
    }
  }
  renderSnowmen();
  paintTreeUI();
}

function lightTree(on, persist = false) {
  tree.lit = on;
  const sc = STAR_COL[tree.star] || STAR_COL.gold;
  tree.starMesh.material.color.setHex(on ? sc[0] : sc[1]);
  paintTreeBulbs(performance.now() / 1000);
  if (persist && vil.id) {
    vil.setTree({ lit: on });
    if (sync) sync.pushTree();
  }
}

/* ───────── 가로등과 전구 줄 ───────── */
const lampHeadMat = basic(0xFFE3A0);
let garlandBulbs = null;
{
  const post = lam(0x2B2A33), pts = [];
  for (let i = 0; i < VIL_MAX; i++) {
    const a = (i / VIL_MAX) * Math.PI * 2, x = Math.sin(a) * R_LAMP, z = Math.cos(a) * R_LAMP;
    mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.9, 8), post, x, 1.45, z);
    mesh(new THREE.SphereGeometry(0.2, 12, 10), lampHeadMat, x, 3.0, z);
    pts.push([x, 2.75, z]);
  }
  const PER = 11, N = PER * VIL_MAX;
  garlandBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xFFFFFF }), N);
  const m4 = new THREE.Matrix4(), c = new THREE.Color(), cols = [0xFFE08A, 0xFF7B6B, 0x9BE0FF, 0xFFF4D0];
  let n = 0;
  for (let i = 0; i < VIL_MAX; i++) {
    const a = pts[i], b = pts[(i + 1) % VIL_MAX];
    for (let k = 1; k <= PER; k++) { const t = k / (PER + 1), sag = Math.sin(t * Math.PI) * 0.55; m4.makeTranslation(a[0] + (b[0] - a[0]) * t, a[1] - sag, a[2] + (b[2] - a[2]) * t); garlandBulbs.setMatrixAt(n, m4); garlandBulbs.setColorAt(n, c.setHex(cols[n % cols.length])); n++; }
  }
  scene.add(garlandBulbs);
}
function setAmbientBright(k) {
  hemi.intensity = 1.15 * k;
  moon.intensity = 0.75 * k;
  lampHeadMat.color.setHex(0xFFE3A0).multiplyScalar(0.35 + 0.65 * k);
  garlandBulbs.material.color.setHex(0xFFFFFF).multiplyScalar(0.35 + 0.65 * k);
}

/* ───────── 집 8채 ───────── */
const STYLES = [[0xC8553D, 0x5A2E22], [0x3E7D5E, 0x2B3F33], [0x4F6FB8, 0x2C3558], [0xE3B04B, 0x6B4630], [0x9A6FB0, 0x43305A], [0xE8E1D4, 0x8C3B2E], [0x5FA8A0, 0x2E4E4A], [0xD98A9E, 0x6A3A48]];
const posOf = (i) => { const a = angOf(i); return [Math.sin(a) * R_HOUSE, Math.cos(a) * R_HOUSE]; };
const doorOf = (i) => { const a = angOf(i), r = R_HOUSE - 2.75; return [Math.sin(a) * r, Math.cos(a) * r]; };
const houses = [];
const winOn = new THREE.MeshBasicMaterial({ color: 0xFFD98A }), winOff = new THREE.MeshBasicMaterial({ color: 0x27304F });
function buildHouse(i) {
  const old = houses[i];
  if (old) { scene.remove(old.g); old.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); dropLabel(old.lab); }
  const e = vil.entry(i), g = new THREE.Group(), [x, z] = posOf(i);
  g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); g.userData.slot = i;
  const h = { g, win: [], lab: null, sig: '' };
  if (e) {
    const [wall, roof] = STYLES[e.style % STYLES.length];
    mesh(new THREE.BoxGeometry(3.2, 2.4, 2.8), lam(wall), 0, 1.2, 0, g);
    const r = mesh(new THREE.ConeGeometry(2.75, 1.7, 4), lam(roof), 0, 3.25, 0, g); r.rotation.y = Math.PI / 4; r.scale.set(1.02, 1, 0.9);
    const cap = mesh(new THREE.ConeGeometry(2.0, 0.55, 4), lam(0xF4F8FF), 0, 3.85, 0, g); cap.rotation.y = Math.PI / 4; cap.scale.set(1.02, 1, 0.9);
    mesh(new THREE.BoxGeometry(0.45, 1.0, 0.45), lam(0x7A6A60), 0.9, 3.7, -0.4, g);
    mesh(new THREE.BoxGeometry(0.78, 1.45, 0.08), lam(0x5A3824), 0, 0.73, 1.42, g);
    mesh(new THREE.SphereGeometry(0.05, 8, 6), basic(0xE7B441), 0.27, 0.75, 1.48, g);
    for (const wx of [-1.0, 1.0]) h.win.push(mesh(new THREE.PlaneGeometry(0.62, 0.6), winOff, wx, 1.45, 1.41, g));
    const wreath = mesh(new THREE.TorusGeometry(0.2, 0.06, 6, 14), lam(0x2F6B45), 0, 1.65, 1.47, g); wreath.name = 'wreath';
  } else {
    const wood = lam(0x8A6A4A);
    for (let k = -2; k <= 2; k++) { mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, k * 0.75, 0.3, 1.3, g); mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), wood, k * 0.75, 0.3, -1.3, g); }
    mesh(new THREE.BoxGeometry(3.1, 0.08, 0.06), wood, 0, 0.45, 1.3, g); mesh(new THREE.BoxGeometry(3.1, 0.08, 0.06), wood, 0, 0.45, -1.3, g);
    mesh(new THREE.BoxGeometry(0.09, 1.3, 0.09), wood, 0, 0.65, 1.6, g);
    mesh(new THREE.BoxGeometry(1.0, 0.5, 0.06), lam(0xC9A77A), 0, 1.3, 1.62, g);
  }
  const hit = mesh(new THREE.BoxGeometry(3.6, 4.4, 3.6), new THREE.MeshBasicMaterial({ visible: false }), 0, 2.2, 0, g); hit.userData.hit = i;
  scene.add(g);
  houses[i] = h;
  paintHouse(i);
}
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
const pos = { x: 2.3, z: 5.6, tx: null, tz: null, enter: -1 };
if (back && Number.isInteger(back.slot) && back.slot >= 0 && back.slot < VIL_MAX) { [pos.x, pos.z] = doorOf(back.slot); me.turnTo(-pos.x, -pos.z); }
me.root.position.set(pos.x, 0, pos.z); me.root.rotation.y = me.face;
const others = new Map();
let menNow = []; // 광장에 서 있는 눈사람 (vil.tree.men 의 사본, renderSnowmen 이 채운다)
const free = (x, z) => {
  const r = Math.hypot(x, z);
  if (r < TREE_R + 0.5 || r > R_EDGE) return false;
  for (let i = 0; i < VIL_MAX; i++) { const [hx, hz] = posOf(i); if (Math.hypot(x - hx, z - hz) < 2.25) return false; }
  // 눈사람은 지나갈 수 없다. 이미 너무 가까이 서 있으면(바로 앞에 누가 세웠을 때) 멀어지는 쪽으로는 걸을 수 있다
  for (const m of menNow) { const d = Math.hypot(x - m.x, z - m.z); if (d < 0.6 && d < Math.hypot(pos.x - m.x, pos.z - m.z)) return false; }
  return true;
};
function syncPeople() {
  if (!sync) return;
  const seen = new Set();
  let added = false;
  for (const [id, p] of sync.people) {
    if (!p || p.where !== 'plaza') continue;
    seen.add(id);
    let o = others.get(id);
    const lk = cleanLook(p.look || DEFAULT_LOOK), x = Number.isFinite(p.x) ? p.x : 0, z = Number.isFinite(p.z) ? p.z : 6;
    if (!o) { added = true; o ={ A: makeAvatar(lk), x, z, tx: x, tz: z, tag: null, bub: null, bubT: 0, emo: null, emoT: 0, name: '' }; o.A.root.position.set(x, 0, z); scene.add(o.A.root); others.set(id, o); }
    else if (JSON.stringify(o.A.look) !== JSON.stringify(lk)) o.A.setLook(lk);
    const name = clean(p.name, 12) || '친구';
    if (name !== o.name) { o.name = name; dropLabel(o.tag); o.tag = label(name, { h: 0.34, bg: 'rgba(20,14,28,.72)', fg: '#FFF4E0' }); o.tag.position.set(0, 1.75, 0); o.A.root.add(o.tag); }
  }
  for (const [id, o] of others) if (!seen.has(id)) { scene.remove(o.A.root); dropLabel(o.tag); dropLabel(o.bub); dropLabel(o.emo); others.delete(id); }
  const n = others.size + 1;
  $('online').textContent = n > 1 ? `광장 ${n}명` : '혼자';
  $('online').dataset.m = n > 1 ? 'on' : 'off';
  paintHouses();
  if (added && hunt && hunt.lead) sendHunt(); // 선물 찾기 중에 온 사람에게도 판을 알려 준다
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

/* ───────── 1인칭으로 보기 (집의 👁 1인칭을 광장에) ───────── */
// 위의 👁 단추로 켜고 끈다(이 기기에 기억, key('vpov')). 1인칭에서는 내 눈높이에서 보고, 화면을 끌어서 둘러본다. 내 아바타는 내 화면에서만 숨는다.
// 걷기: 왼쪽 아래 조이스틱(보는 쪽 기준), 키보드 W·S·↑·↓ 앞뒤, A·D 옆걸음, ←·→ 고개 돌리기. 바닥·집·트리를 누르는 것은 그대로 된다.
// fy = 보는 쪽(바닥에서 (sin fy, cos fy) 쪽, 아바타의 face 와 같은 뜻), fpitch = 위아래(위가 +)
const eye = new THREE.PerspectiveCamera(70, 1, 0.05, 140);
const EYE_H = 1.18;
let fp = store.get(key('vpov')) === 'fp';
let fy = Math.atan2(-pos.x, -pos.z), fpitch = 0.05;
const joy = { x: 0, y: 0 }; // 조이스틱 (-1 ~ 1)
const cam = () => (fp ? eye : camera);
function applyPov() {
  me.root.visible = !fp;
  document.body.classList.toggle('fp', fp);
  $('pov').setAttribute('aria-pressed', String(fp));
  $('pov').setAttribute('aria-label', fp ? '내려다보기' : '1인칭으로 보기');
  $('stick').hidden = !fp || !!panel;
  if ($('stick').hidden) { joy.x = joy.y = 0; $('stick').firstElementChild.style.transform = ''; }
}
function setPov(on) {
  fp = !!on;
  store.set(key('vpov'), fp ? 'fp' : 'top');
  if (fp) { fy = Math.atan2(-pos.x, -pos.z); fpitch = 0.05; } // 처음에는 광장 트리 쪽을 본다
  applyPov();
  toast(fp ? '👁 1인칭으로 보는 중. 화면을 끌어서 둘러봐요' : '내려다보는 중');
  return fp;
}
$('pov').addEventListener('click', () => setPov(!fp));
{
  const st = $('stick'), knob = st.firstElementChild;
  let id = null;
  const move = (e) => {
    const r = st.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.7), y = (e.clientY - r.top - R) / (R * 0.7);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    joy.x = x; joy.y = y;
    knob.style.transform = `translate(${x * R * 0.55}px, ${y * R * 0.55}px)`;
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  st.addEventListener('pointerdown', (e) => { id = e.pointerId; try { st.setPointerCapture(id); } catch (_) { /* 무시 */ } move(e); e.preventDefault(); });
  st.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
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
      if (member && vil.slotOf(home.id) < 0) {
        if (vil.register({ roomId: home.id, key: home.key, name: myName, look }) < 0) return showFull();
        sync.roster(); sync.hello();
      }
      rebuildHouses();
      if (joining) tryJoin();
    },
    ptree: () => renderPlazaTree(),
    snap: () => paintHouses(),
    msg: onMsg,
    up() { if (joining) { clearTimeout(joinT); joinT = setTimeout(tryJoin, JOIN_WAIT); } },
    full() { toast('광장에 사람이 너무 많아요. 잠시 뒤에 다시 와 주세요'); },
  });
}
function tryJoin() {
  if (!joining) return;
  clearTimeout(joinT);
  const i = vil.register({ roomId: home.id, key: home.key, name: myName, look });
  if (i < 0) { if (gotRoster || vil.count >= VIL_MAX) showFull(); return; }
  joining = false; member = true; vil.commit();
  history.replaceState(null, '', location.pathname + location.search + '#vil=' + vil.id);
  rebuildHouses(); renderPlazaTree();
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
  else if (m.t === 'snow' && Number.isFinite(m.x) && Number.isFinite(m.z) && Number.isFinite(m.dx) && Number.isFinite(m.dz)) spawnSnowball(m.x, m.z, m.dx, m.dz, from);
  else if (m.t === 'fx' && FX[m.k]) FX[m.k](false);
  else if (m.t === 'hunt') gotHunt(m, from);
  else if (m.t === 'grab') gotGrab(m, from);
}
let posT = 0, lastSent = '';
function sendPos(force) { if (!sync) return; const k = `${pos.x.toFixed(2)},${pos.z.toFixed(2)}`; if (!force && k === lastSent) return; lastSent = k; sync.send({ t: 'pos', x: Math.round(pos.x * 100) / 100, z: Math.round(pos.z * 100) / 100 }); }

/* ───────── 집 오가기 ───────── */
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
  rebuildHouses(); renderPlazaTree(); connect();
  toast('새 마을을 만들었어요! "집들"에서 초대 링크를 보내 보세요 🏘️');
}
$('mkVil').addEventListener('click', makeVillage); $('fullNew').addEventListener('click', makeVillage);

/* ───────── 트리 꾸미기 · 소원 쪽지 · 오로라 ───────── */
let pickOrn = 'ballR';
function addOrn(k, y, a) {
  if (!vil.id || !member) return false;
  if (vil.tree.orns.length >= PTREE_MAX) { toast(`장식은 최대 ${PTREE_MAX}개까지 달 수 있어요`); return false; }
  const id = rnd(6);
  vil.setTree((t) => ({ ...t, orns: [...t.orns, { id, k, y, a }] }));
  renderPlazaTree();
  if (sync) sync.pushTree();
  return true;
}
function removeNearOrn(y, a) {
  const list = vil.tree.orns;
  let best = -1, bestD = 0.85;
  const r1 = treeRAt(y), x1 = Math.sin(a) * r1, z1 = Math.cos(a) * r1;
  list.forEach((o, i) => {
    const r2 = treeRAt(o.y), d = Math.hypot(Math.sin(o.a) * r2 - x1, o.y - y, Math.cos(o.a) * r2 - z1);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best < 0) return false;
  vil.setTree((t) => ({ ...t, orns: t.orns.filter((_, i) => i !== best) }));
  renderPlazaTree();
  if (sync) sync.pushTree();
  return true;
}
function setLights(mode) {
  if (!vil.id || !member) return false;
  vil.setTree({ lights: mode, lit: true });
  renderPlazaTree();
  if (sync) sync.pushTree();
  return true;
}
function setStar(mode) {
  if (!vil.id || !member) return false;
  vil.setTree({ star: mode });
  renderPlazaTree();
  if (sync) sync.pushTree();
  return true;
}
function addWish(text) {
  if (!vil.id || !member) return false;
  const cleanText = clean(text, 40);
  if (!cleanText) return false;
  vil.setTree((t) => ({ ...t, wishes: [...t.wishes.slice(-(WISH_MAX - 1)), { id: rnd(6), by: myName || '이웃', text: cleanText, at: Date.now() }] }));
  renderPlazaTree();
  if (sync) sync.pushTree();
  toast('🌟 트리에 소원 쪽지를 달았어요!');
  tone(988, 0.22, 0.08);
  return true;
}
function paintTreeUI() {
  const t = vil.tree;
  for (const b of document.querySelectorAll('#ornList .chip')) b.setAttribute('aria-pressed', String(b.dataset.v === pickOrn));
  for (const b of document.querySelectorAll('#lightList .chip')) b.setAttribute('aria-pressed', String(b.dataset.v === t.lights));
  for (const b of document.querySelectorAll('#starList .chip')) b.setAttribute('aria-pressed', String(b.dataset.v === t.star));
  const ab = $('auroraBtn'); if (ab) ab.textContent = t.aurora !== false ? '🌌 오로라 끄기' : '🌌 오로라 켜기';
  const h = $('treeHint');
  if (h) h.textContent = pickOrn === 'erase' ? '트리 위의 장식을 눌러 지워요' : '장식을 고르고 가운데 큰 트리를 눌러 달아요';
}
{
  const ol = $('ornList');
  for (const o of [...ORN_DEF, { k: 'erase', icon: '🧽', name: '지우기' }]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.v = o.k; b.textContent = `${o.icon} ${o.name}`;
    b.addEventListener('click', () => { pickOrn = o.k; paintTreeUI(); });
    ol.appendChild(b);
  }
  const ll = $('lightList');
  for (const l of LIGHT_DEF) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.v = l.id; b.textContent = l.label;
    b.addEventListener('click', () => setLights(l.id));
    ll.appendChild(b);
  }
  const sl = $('starList');
  for (const s of STAR_DEF) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.v = s.id; b.textContent = s.label;
    b.addEventListener('click', () => setStar(s.id));
    sl.appendChild(b);
  }
  $('auroraBtn').addEventListener('click', () => {
    if (!vil.id || !member) return;
    vil.setTree((t) => ({ ...t, aurora: t.aurora === false }));
    renderPlazaTree(); if (sync) sync.pushTree();
  });
  $('ornUndo').addEventListener('click', () => {
    if (!vil.tree.orns.length) return;
    vil.setTree((t) => ({ ...t, orns: t.orns.slice(0, -1) }));
    renderPlazaTree(); if (sync) sync.pushTree();
  });
  $('ornClear').addEventListener('click', () => {
    if (!vil.tree.orns.length) return;
    vil.setTree({ orns: [] });
    renderPlazaTree(); if (sync) sync.pushTree();
    toast('광장 트리 장식을 비웠어요');
  });
  $('wishForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('wishIn');
    if (addWish(inp.value)) inp.value = '';
  });
}

/* ───────── 광장 눈싸움 · 산타 썰매 ───────── */
const snowballs = [];
let lastSnowAt = 0;
function spawnSnowball(x, z, dx, dz, fromId) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), basic(0xFFFFFF));
  m.position.set(x, 1.05, z);
  scene.add(m);
  snowballs.push({ m, vx: dx * 9.5, vy: 2.2, vz: dz * 9.5, t: 0, fromId });
  tone(380, 0.08, 0.06);
}
function throwSnowball() {
  const now = performance.now();
  if (!member || now - lastSnowAt < 450) return false;
  lastSnowAt = now;
  const a = fp ? fy : me.face || 0, dx = Math.sin(a), dz = Math.cos(a); // 1인칭이면 보는 쪽으로
  spawnSnowball(pos.x + dx * 0.4, pos.z + dz * 0.4, dx, dz, 'me');
  if (sync) sync.send({ t: 'snow', x: Math.round((pos.x + dx * 0.4) * 100) / 100, z: Math.round((pos.z + dz * 0.4) * 100) / 100, dx: Math.round(dx * 100) / 100, dz: Math.round(dz * 100) / 100 });
  return true;
}
$('snowBtn').addEventListener('click', throwSnowball);

let santaObj = null, santaT = -1;
function makeSanta() {
  const g = new THREE.Group();
  // 썰매 본체
  mesh(new THREE.BoxGeometry(1.1, 0.45, 0.65), basic(0xC8332B), 0, 0.25, 0, g);
  mesh(new THREE.BoxGeometry(1.15, 0.08, 0.7), basic(0xFFD166), 0, 0.48, 0, g);
  // 산타
  mesh(new THREE.SphereGeometry(0.24, 8, 6), basic(0xE63946), -0.1, 0.68, 0, g);
  mesh(new THREE.SphereGeometry(0.16, 8, 6), basic(0xFFE0C2), -0.1, 0.98, 0, g);
  mesh(new THREE.ConeGeometry(0.16, 0.3, 8), basic(0xE63946), -0.1, 1.2, 0, g);
  // 루돌프
  mesh(new THREE.BoxGeometry(0.6, 0.34, 0.28), basic(0x8C5A3C), 1.3, 0.35, 0, g);
  mesh(new THREE.SphereGeometry(0.16, 8, 6), basic(0x8C5A3C), 1.68, 0.56, 0, g);
  mesh(new THREE.SphereGeometry(0.06, 6, 6), basic(0xFF3B30), 1.84, 0.56, 0, g); // 빨간 코
  return g;
}
function flySanta(mine) {
  if (santaT >= 0) return false;
  if (!santaObj) { santaObj = makeSanta(); scene.add(santaObj); }
  santaObj.visible = true;
  santaT = 0;
  tone(1046, 0.2, 0.08, 0); tone(1318, 0.2, 0.08, 0.14); tone(1568, 0.3, 0.09, 0.28);
  toast(mine ? '🎅 밤하늘에 산타 썰매가 지나가요!' : '🎅 친구가 산타 썰매를 불렀어요!');
  return true;
}
$('santaBtn').addEventListener('click', () => { if (FX.santa(true) && sync) sync.send({ t: 'fx', k: 'santa' }); });

/* ───────── 눈사람 세우기 (집 마당의 눈사람을 광장에) ───────── */
// 놀이 판의 "⛄ 눈사람 세우기" → 내 앞(1인칭이면 보는 쪽) 1.3m 에 2단이나 3단 눈사람이 쑥 자라나 나를 바라본다.
// 광장 트리 상태(vil.tree.men)라서 저장되고, 늦게 온 사람에게도 보인다. SNOWMAN_MAX 개를 넘으면 가장 오래된 눈사람부터 녹는다.
// 목도리 색은 눈사람마다 다르다(id 로 정한다). 눈사람이 선 자리는 지나갈 수 없다(free).
const SCARF = [0xD9483B, 0x2F9E6E, 0x3B6FD9, 0xE0A126, 0x9B59B6, 0xE85D9A];
const manMat = { snow: new THREE.MeshLambertMaterial({ color: 0xF6F9FF, emissive: 0x2C3A56 }), coal: lam(0x1E1E24), carrot: lam(0xF08A24), stick: lam(0x6B4428), hat: lam(0x24202A), band: lam(0xC8332B) };
const scarfMats = SCARF.map((c) => lam(c));
const manGeo = {
  ball: new THREE.SphereGeometry(1, 18, 14), dot: new THREE.SphereGeometry(1, 6, 5), nose: new THREE.ConeGeometry(0.045, 0.22, 8),
  arm: new THREE.CylinderGeometry(0.022, 0.03, 0.62, 5), brim: new THREE.CylinderGeometry(0.26, 0.26, 0.035, 14),
  crown: new THREE.CylinderGeometry(0.16, 0.17, 0.26, 14), band: new THREE.CylinderGeometry(0.173, 0.173, 0.06, 14), scarf: new THREE.TorusGeometry(1, 0.3, 6, 18),
};
const menGroup = new THREE.Group(); scene.add(menGroup);
const menObj = new Map(); // id → { g, grow }  grow = 자라나는 연출(0~1, 1 이면 다 자람)
const hashOf = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function makeManMesh(m) {
  const g = new THREE.Group();
  const part = (geo, mat, x, y, z, s) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); if (s) o.scale.setScalar(s); g.add(o); return o; };
  const rs = m.n === 2 ? [0.42, 0.27] : [0.42, 0.31, 0.22];
  const ys = [];
  rs.forEach((r, i) => { ys.push(i === 0 ? r * 0.85 : ys[i - 1] + rs[i - 1] * 0.78 + r * 0.78); part(manGeo.ball, manMat.snow, 0, ys[i], 0, r); });
  const hr = rs[rs.length - 1], hy = ys[ys.length - 1], br = rs[rs.length - 2], by = ys[ys.length - 2];
  // 얼굴: 숯 눈, 당근 코, 숯 입
  for (const sx of [-1, 1]) part(manGeo.dot, manMat.coal, sx * hr * 0.36, hy + hr * 0.22, hr * 0.9, 0.035);
  const nose = part(manGeo.nose, manMat.carrot, 0, hy, hr * 0.95 + 0.09); nose.rotation.x = Math.PI / 2;
  for (let k = -2; k <= 2; k++) part(manGeo.dot, manMat.coal, k * hr * 0.18, hy - hr * 0.38 + k * k * 0.012, hr * 0.88, 0.022);
  // 단추, 나뭇가지 팔
  for (let k = 0; k < 3; k++) { const dy = br * (0.45 - k * 0.38); part(manGeo.dot, manMat.coal, 0, by + dy, Math.sqrt(br * br - dy * dy) * 0.98, 0.04); }
  for (const sx of [-1, 1]) { const a = part(manGeo.arm, manMat.stick, sx * (br + 0.2), by + br * 0.3, 0); a.rotation.z = -sx * 1.05; }
  // 목도리, 모자
  const sc = part(manGeo.scarf, scarfMats[hashOf(m.id) % SCARF.length], 0, hy - hr * 0.82, 0, hr * 0.95); sc.rotation.x = Math.PI / 2;
  const ht = hy + hr * 0.86;
  part(manGeo.brim, manMat.hat, 0, ht, 0); part(manGeo.crown, manMat.hat, 0, ht + 0.14, 0); part(manGeo.band, manMat.band, 0, ht + 0.05, 0);
  g.position.set(m.x, 0, m.z); g.rotation.y = m.f;
  return g;
}
function renderSnowmen() {
  const list = vil.tree.men;
  menNow = list;
  const ids = new Set(list.map((m) => m.id));
  for (const [id, o] of menObj) if (!ids.has(id)) { menGroup.remove(o.g); menObj.delete(id); }
  for (const m of list) {
    if (menObj.has(m.id)) continue;
    const g = makeManMesh(m), fresh = Math.abs(Date.now() - m.at) < 8000; // 방금 세운 눈사람만 자라나는 연출
    if (fresh) g.scale.setScalar(0.01);
    menGroup.add(g); menObj.set(m.id, { g, grow: fresh ? 0 : 1 });
  }
}
function manSpot(x, z) {
  const r = Math.hypot(x, z);
  if (r < TREE_R + 0.9 || r > R_EDGE - 0.3) return false;
  for (let i = 0; i < VIL_MAX; i++) { const [hx, hz] = posOf(i); if (Math.hypot(x - hx, z - hz) < 2.7) return false; }
  for (const m of menNow) if (Math.hypot(x - m.x, z - m.z) < 1.0) return false;
  return true;
}
let lastManAt = -1e9;
function buildSnowman() {
  if (!vil.id || !member) return false;
  const t = performance.now(); if (t - lastManAt < 1500) return false;
  const a = fp ? fy : me.face || 0, x = pos.x + Math.sin(a) * 1.3, z = pos.z + Math.cos(a) * 1.3;
  if (!manSpot(x, z)) { toast('여기는 눈사람을 세우기엔 좁아요. 조금 넓은 곳에서 해 봐요'); return false; }
  lastManAt = t;
  const m = { id: rnd(6), x, z, f: Math.atan2(pos.x - x, pos.z - z), n: Math.random() < 0.4 ? 2 : 3, by: myName || '이웃', at: Date.now() };
  vil.setTree((tr) => ({ ...tr, men: [...tr.men, m].slice(-SNOWMAN_MAX) }));
  renderPlazaTree();
  if (sync) sync.pushTree();
  toast('⛄ 광장에 눈사람을 세웠어요!');
  tone(784, 0.16, 0.08); tone(988, 0.2, 0.08, 0.12); tone(1175, 0.26, 0.08, 0.24);
  return true;
}
$('manBtn').addEventListener('click', buildSnowman);

/* ───────── 선물 찾기 (집의 "같이 놀기" 선물 찾기를 광장에) ───────── */
// 놀이 판의 "🎁 선물 찾기" → 광장 곳곳에 반짝이는 선물 HUNT_N 개가 생긴다. 걸어가 닿으면(GRAB_R) 줍는다. HUNT_MS 안에 다 주우면 끝.
// 판은 저장하지 않고 소식으로만 오간다(한 번에 한 판):
//   { t: 'hunt', g, pts: [[x, z]…], got: [[n, 이름]…], left }  판 (시작한 사람이 보낸다. 판 도중에 온 사람에게도 다시 보낸다)
//   { t: 'grab', g, n }                                      n 번 선물을 내가 주웠다 (먼저 받은 것이 이긴다)
// 혼자 하면 다 찾은 시간이 이 기기의 기록(key('vhuntBest'))으로 남는다. 여럿이면 많이 주운 사람이 1등.
const HUNT_N = 8, HUNT_MS = 90000, GRAB_R = 0.65;
let hunt = null; // { g, lead, solo, t0, end, mine, pts: [{ x, z, by, me, m }] }
const giftGeo = { box: new THREE.BoxGeometry(0.42, 0.36, 0.42), rib1: new THREE.BoxGeometry(0.44, 0.38, 0.08), rib2: new THREE.BoxGeometry(0.08, 0.38, 0.44), bow: new THREE.TorusGeometry(0.08, 0.028, 6, 10) };
const GIFT_COL = [0xD9483B, 0x2F9E6E, 0x3B6FD9, 0xE0A126, 0x9B59B6];
const okG = (v) => typeof v === 'string' && /^[a-z0-9]{4,12}$/.test(v);
function giftMesh(n) {
  const g = new THREE.Group(), rib = basic(0xFFE27A);
  mesh(giftGeo.box, basic(GIFT_COL[n % GIFT_COL.length]), 0, 0, 0, g);
  mesh(giftGeo.rib1, rib, 0, 0, 0, g); mesh(giftGeo.rib2, rib, 0, 0, 0, g);
  for (const s of [-1, 1]) { const b = mesh(giftGeo.bow, rib, s * 0.07, 0.24, 0, g); b.rotation.y = Math.PI / 2; b.rotation.x = s * 0.5; }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: flake, color: 0xFFE9A8, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  glow.scale.setScalar(1.25); g.add(glow);
  scene.add(g);
  return g;
}
function dropGift(p) {
  if (!p.m) return;
  scene.remove(p.m);
  p.m.traverse((o) => { if (o.material) o.material.dispose(); }); // 모양(giftGeo)과 눈송이 그림(flake)은 같이 쓰므로 두고 재질만
  p.m = null;
}
const nameOf = (id) => (id === 'me' ? myName || '나' : (others.get(id) && others.get(id).name) || '친구');
function huntSpots() {
  const pts = [];
  for (let tries = 0; pts.length < HUNT_N && tries < 800; tries++) {
    const a = Math.random() * Math.PI * 2, r = TREE_R + 1.4 + Math.random() * (R_EDGE - TREE_R - 2.2), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (!manSpot(x, z) || Math.hypot(x - pos.x, z - pos.z) < 2) continue;
    if (pts.some((p) => Math.hypot(p[0] - x, p[1] - z) < 2.2)) continue;
    pts.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
  }
  return pts;
}
function setHunt(h, lead) {
  clearHunt();
  const t = performance.now();
  hunt = { g: h.g, lead, solo: lead && others.size === 0, t0: t, end: t + h.left, mine: 0, pts: h.pts.map(([x, z]) => ({ x, z, by: '', me: false, m: null })) };
  for (const [n, who] of h.got) if (hunt.pts[n]) hunt.pts[n].by = who;
  hunt.pts.forEach((p, n) => { if (!p.by) { p.m = giftMesh(n); p.m.position.set(p.x, 0.3, p.z); } });
  $('huntBar').hidden = false;
  paintHunt();
}
function clearHunt() {
  if (hunt) for (const p of hunt.pts) dropGift(p);
  hunt = null;
  $('huntBar').hidden = true;
}
function sendHunt() {
  if (!sync || !hunt) return;
  sync.send({ t: 'hunt', g: hunt.g, pts: hunt.pts.map((p) => [p.x, p.z]), got: hunt.pts.map((p, n) => (p.by ? [n, p.by] : null)).filter(Boolean), left: Math.max(0, Math.round(hunt.end - performance.now())) });
}
function startHunt() {
  if (!member) return false;
  if (hunt) { toast('선물 찾기가 벌써 진행 중이에요'); return false; }
  const pts = huntSpots();
  if (pts.length < 3) { toast('선물을 숨길 자리가 없어요'); return false; }
  setHunt({ g: rnd(8), pts, got: [], left: HUNT_MS }, true);
  sendHunt();
  toast(`🎁 광장 곳곳에 선물 ${pts.length}개를 숨겼어요! 걸어가서 주워요`);
  tone(659, 0.14, 0.08); tone(880, 0.18, 0.08, 0.12);
  return true;
}
function gotHunt(m, from) {
  if (!okG(m.g) || !Array.isArray(m.pts) || !m.pts.length || m.pts.length > 12) return;
  const pts = [];
  for (const p of m.pts) { if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || Math.hypot(p[0], p[1]) > 20) return; pts.push([p[0], p[1]]); }
  const got = (Array.isArray(m.got) ? m.got : []).filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < pts.length).map((x) => [x[0], clean(x[1], 12) || '친구']);
  const left = Number.isFinite(m.left) ? Math.max(0, Math.min(HUNT_MS, m.left)) : 0;
  if (hunt && hunt.g === m.g) { for (const [n, who] of got) take(n, who, false); return; } // 같은 판: 주운 것만 맞춘다
  if (hunt || left < 1000) return; // 한 번에 한 판
  setHunt({ g: m.g, pts, got, left }, false);
  toast(`🎁 ${nameOf(from)}님이 선물 찾기를 시작했어요! 광장의 선물을 주워요`);
}
function gotGrab(m, from) {
  if (!hunt || m.g !== hunt.g || !Number.isInteger(m.n)) return;
  take(m.n, nameOf(from), false);
}
// n 번 선물을 who 가 주웠다. 이미 누가 주웠으면 그대로 둔다
function take(n, who, mine) {
  const p = hunt && hunt.pts[n];
  if (!p || p.by) return false;
  p.by = who; p.me = mine;
  dropGift(p);
  if (mine) shower(10);
  if (mine) { hunt.mine++; toast(`🎁 선물을 주웠어요! (${hunt.mine}개)`); tone(988, 0.12, 0.09); tone(1319, 0.2, 0.09, 0.1); }
  paintHunt();
  if (hunt.pts.every((q) => q.by)) finishHunt();
  return true;
}
function finishHunt() {
  if (!hunt) return;
  const h = hunt, found = h.pts.filter((p) => p.by).length, all = found === h.pts.length;
  const sec = Math.round((performance.now() - h.t0) / 100) / 10;
  let msg;
  if (!found) msg = '🎁 시간이 다 됐어요. 선물은 다음에 찾아봐요';
  else if (h.solo && all) {
    const best = store.get(key('vhuntBest'));
    const isNew = !(Number.isFinite(best) && best <= sec);
    if (isNew) store.set(key('vhuntBest'), sec);
    msg = isNew ? `🏆 ${sec}초 만에 다 찾았어요! 새 기록이에요` : `🎁 ${sec}초 만에 다 찾았어요! (내 기록 ${best}초)`;
  } else {
    const score = new Map();
    for (const p of h.pts) if (p.by) { const k = p.me ? myName || '나' : p.by; score.set(k, (score.get(k) || 0) + 1); }
    const [top, cnt] = [...score.entries()].sort((a, b) => b[1] - a[1])[0];
    msg = `🎁 선물 찾기 끝! 1등 ${top} (${cnt}개)${h.mine ? ` · 나는 ${h.mine}개` : ''}`;
  }
  clearHunt();
  toast(msg);
  if (found) { tone(784, 0.16, 0.09); tone(988, 0.16, 0.09, 0.14); tone(1319, 0.32, 0.1, 0.28); shower(20); }
}
let huntPaintT = 0;
function paintHunt() {
  if (!hunt) return;
  const left = hunt.pts.filter((p) => !p.by).length, ms = Math.max(0, hunt.end - performance.now()), s = Math.ceil(ms / 1000);
  $('huntBar').textContent = `🎁 선물 찾기 · 남은 선물 ${left}/${hunt.pts.length} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} · 내가 주운 것 ${hunt.mine}`;
}
// 그림마다: 선물이 둥실거리며 돌고, 가까이 가면 줍는다. 시간이 다 되면 끝
function tickHunt(dt, now) {
  if (!hunt) return;
  const g = hunt.g;
  hunt.pts.forEach((p, n) => {
    if (!p.m || p.by) return;
    p.m.position.y = 0.3 + Math.sin(now / 320 + n) * 0.08;
    p.m.rotation.y += dt * 1.4;
    if (member && Math.hypot(pos.x - p.x, pos.z - p.z) < GRAB_R && take(n, myName || '나', true) && sync) sync.send({ t: 'grab', g, n });
  });
  if (!hunt) return; // 방금 다 주워서 끝났을 수 있다
  if (performance.now() >= hunt.end) { finishHunt(); return; }
  huntPaintT -= dt; if (huntPaintT <= 0) { huntPaintT = 0.25; paintHunt(); }
}
$('huntBtn').addEventListener('click', startHunt);

/* ───────── 화면 아래 판 ───────── */
let panel = '';
function setPanel(k) {
  panel = panel === k ? '' : k;
  for (const [id, m] of [['chatP', 'chat'], ['emoP', 'emo'], ['treeP', 'tree'], ['listP', 'list']]) $(id).hidden = panel !== m;
  for (const b of document.querySelectorAll('#tabs button[data-m]')) b.setAttribute('aria-pressed', String(b.dataset.m === panel));
  if (panel === 'list') paintList();
  if (panel === 'tree') paintTreeUI();
  applyPov(); // 아래 판이 열려 있으면 조이스틱은 숨긴다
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
for (const a of ACTS.filter((x) => x.id !== 'eat')) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = a.icon; b.setAttribute('aria-label', a.name);
  b.addEventListener('click', () => { emote('me', a.id); if (sync) sync.send({ t: 'emo', a: a.id }); });
  $('emoList').appendChild(b);
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }

/* ───────── 소리(WebAudio) · 눈/반짝이 샤워 ───────── */
let ac = null;
function audio() {
  try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (_) { ac = null; }
  return ac;
}
function tone(f, dur = 0.14, vol = 0.1, delay = 0) {
  const a = audio(); if (!a) return;
  try {
    const t0 = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.04);
  } catch (_) {}
}
function boomSfx() {
  const a = audio(); if (!a) return;
  try {
    const len = Math.floor(a.sampleRate * 0.28), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = 340; g.gain.value = 0.18;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  } catch (_) {}
}
function playCarol() {
  const notes = [[659, 0], [659, 0.2], [659, 0.4], [659, 0.72], [659, 0.92], [659, 1.12], [659, 1.44], [784, 1.64], [523, 1.84], [587, 2.04], [659, 2.24]];
  for (const [f, d] of notes) tone(f, 0.28, 0.09, d);
}
function shower(n) {
  const box = $('party'); if (!box) return;
  for (let k = 0; k < n; k++) {
    const e = document.createElement('i'), sp = Math.random() < 0.45, dur = 2.6 + Math.random() * 2.0;
    e.textContent = sp ? '✨' : '❄️'; e.className = 'snow';
    e.style.left = (2 + Math.random() * 96) + '%';
    e.style.animationDuration = dur + 's';
    e.style.animationDelay = (Math.random() * 0.5) + 's';
    e.style.fontSize = (sp ? 15 : 13) + Math.random() * 14 + 'px';
    box.appendChild(e);
    setTimeout(() => e.remove(), (dur + 0.6) * 1000);
  }
}

/* ───────── 광장 행사: 화려한 점등식 · 다단 폭죽 · 산타 · 단체 사진 ───────── */
let busy = false, ceremony = null;
const rockets = [], bursts = [];
function burst(x, y, z, dual = true, hueOpt = null) {
  boomSfx();
  skyFlash.position.set(x, y, z);
  skyFlash.color.setHSL(hueOpt == null ? Math.random() : hueOpt, 0.9, 0.7);
  skyFlash.intensity = 4.5;
  const makeShell = (N, speed, hue, size) => {
    const p = new Float32Array(N * 3), v = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), s = speed * (0.75 + Math.random() * 0.45);
      p.set([x, y, z], i * 3);
      v.set([Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s, Math.sin(ph) * Math.sin(th) * s], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: new THREE.Color().setHSL(hue, 0.95, 0.65), size, map: flake, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(g, m); scene.add(pts);
    bursts.push({ pts, v, t: 0, life: 2.1 });
  };
  const h1 = hueOpt == null ? Math.random() : hueOpt;
  makeShell(90, 4.6, h1, 0.42);
  if (dual) makeShell(45, 2.5, (h1 + 0.18) % 1, 0.34);
}
function launchRocket(tx, ty, tz) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), basic(0xFFF3B0));
  m.position.set(tx * 0.4, 1.5, tz * 0.4);
  scene.add(m);
  rockets.push({ m, sx: tx * 0.4, sy: 1.5, sz: tz * 0.4, tx, ty, tz, t: 0, dur: 0.55 + Math.random() * 0.25 });
}
function startFireworks(count = 12) {
  for (let k = 0; k < count; k++) {
    setTimeout(() => {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 7;
      launchRocket(Math.sin(a) * r, 10 + Math.random() * 5.5, Math.cos(a) * r);
    }, k * 360);
  }
}
function countdown(n, end, word, onTick) {
  busy = true;
  const c = $('count'); let k = n;
  const tick = () => {
    if (k > 0) {
      c.className = ''; c.textContent = String(k);
      if (onTick) onTick(k);
      k--;
      setTimeout(tick, 750);
      return;
    }
    c.className = 'word'; c.textContent = word || '';
    end();
    setTimeout(() => { c.textContent = ''; busy = false; }, word ? 1400 : 0);
  };
  tick();
}
const FX = {
  // 화려한 점등식: 암전 + 3·2·1 카운트다운 → 순차 점등·황금 글로우·눈/반짝이·캐럴 → 자동 다단 폭죽 + 산타 썰매
  light(mine) {
    if (busy) return false;
    ceremony = { phase: 'dim', t: 0, mine };
    tree.cascade = 0;
    countdown(3, () => {
      ceremony = { phase: 'lit', t: 0, mine };
      lightTree(true, mine);
      tone(880, 0.45, 0.14); tone(1320, 0.55, 0.11, 0.09);
      playCarol();
      shower(36);
      burst(0, 4.2, 0, false, 0.12);
      toast(mine ? '🎄 점등! 트리 불빛과 불꽃놀이가 시작돼요!' : '🎄 광장 점등식이 시작됐어요!');
      setTimeout(() => startFireworks(12), 400);
      setTimeout(() => { if (santaT < 0) flySanta(false); }, 1800);
    }, '점등!', () => tone(520, 0.12, 0.1));
    return true;
  },
  fire() { startFireworks(10); return true; },
  santa(mine) { return flySanta(mine); },
  photo() {
    if (busy) return false;
    countdown(3, () => {
      $('flash').classList.remove('on'); void $('flash').offsetWidth; $('flash').classList.add('on');
      renderer.render(scene, cam());
      let url = ''; try { url = renderer.domElement.toDataURL('image/png'); } catch (_) {}
      if (url) { $('photoImg').src = url; $('photoSave').href = url; $('photoP').hidden = false; }
    }, '', () => tone(640, 0.1, 0.08));
    return true;
  },
};
$('photoClose').addEventListener('click', () => { $('photoP').hidden = true; });

/* ───────── 걷기 · 트리 꾸미기 탭 · 방향키 ───────── */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let down = null;
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }; });
// 1인칭: 화면을 끌어서 둘러본다 (조금만 움직이고 떼면 누르기)
canvas.addEventListener('pointermove', (e) => {
  if (!down || !fp) return;
  const mx = e.clientX - down.lx, my = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY;
  fy -= mx * 0.005; fpitch = Math.max(-1.0, Math.min(0.9, fpitch + my * 0.004));
});
canvas.addEventListener('pointercancel', () => { down = null; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) { down = null; return; }
  down = null; tap(e.clientX, e.clientY);
});
function tap(cx, cy) {
  if (full || !member) return;
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam());
  if (panel === 'tree' && treeHit) {
    const th = ray.intersectObject(treeHit, false)[0];
    if (th) {
      const y = Math.max(1.15, Math.min(6.0, th.point.y));
      const a = Math.atan2(th.point.x, th.point.z);
      if (pickOrn === 'erase') removeNearOrn(y, a);
      else addOrn(pickOrn, y, a);
      return;
    }
  }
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
  if (k === 'e') throwSnowball();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
let near = -1;
$('act').addEventListener('click', () => { if (near >= 0) enter(near); });

/* ───────── 그리기 ───────── */
function measure() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 58 : 46; camera.updateProjectionMatrix();
  eye.aspect = w / h; eye.fov = w < h ? 80 : 68; eye.updateProjectionMatrix(); // 세로 화면은 좌우가 좁으니 조금 더 넓게 본다
}
addEventListener('resize', measure);
measure();
const camAt = new THREE.Vector3(pos.x, 0, pos.z);
let frames = 0, last = performance.now(), bulbTick = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  let mx = 0, mz = 0;
  if (fp) {
    // 1인칭: 보는 쪽 기준으로 앞뒤·옆걸음, ←→ 는 고개 돌리기
    let fwd = -joy.y, side = joy.x, turn = 0;
    if (keys.has('arrowup') || keys.has('w')) fwd += 1; if (keys.has('arrowdown') || keys.has('s')) fwd -= 1;
    if (keys.has('a')) side -= 1; if (keys.has('d')) side += 1;
    if (keys.has('arrowleft')) turn += 1; if (keys.has('arrowright')) turn -= 1;
    if (turn) fy += turn * 2.2 * dt;
    if (fwd || side) { pos.tx = null; const fx = Math.sin(fy), fz = Math.cos(fy); mx = fx * fwd - fz * side; mz = fz * fwd + fx * side; }
  } else {
    if (keys.has('arrowup') || keys.has('w')) mz -= 1; if (keys.has('arrowdown') || keys.has('s')) mz += 1;
    if (keys.has('arrowleft') || keys.has('a')) mx -= 1; if (keys.has('arrowright') || keys.has('d')) mx += 1;
  }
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
  let n = -1; for (let i = 0; i < VIL_MAX; i++) { if (!vil.entry(i)) continue; const [dx, dz] = doorOf(i); if (Math.hypot(dx - pos.x, dz - pos.z) < 1.7) n = i; }
  if (n !== near) { near = n; const b = $('act'); b.hidden = n < 0 || !member; if (n >= 0) { const e = vil.entry(n); b.textContent = e.roomId === home.id ? '🚪 내 집 들어가기' : `🚪 ${e.name || '친구'}네 집 들어가기`; } }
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
  // 눈 & 오로라
  const P = snowGeo.attributes.position.array;
  for (let i = 0; i < SNOW_N; i++) { P[i * 3 + 1] -= snowV[i] * dt; P[i * 3] += Math.sin(now / 1300 + i) * 0.12 * dt; if (P[i * 3 + 1] < 0) P[i * 3 + 1] += 18; }
  snowGeo.attributes.position.needsUpdate = true;
  snow.position.set(Math.round(pos.x / 4) * 4, 0, Math.round(pos.z / 4) * 4);
  if (auroraRibbon && auroraRibbon.visible) {
    auroraRibbon.rotation.y = Math.sin(now / 7000) * 0.18;
    auroraRibbon.material.opacity = 0.55 + 0.2 * Math.sin(now / 2600);
  }
  // 눈덩이
  for (let k = snowballs.length - 1; k >= 0; k--) {
    const sb = snowballs[k]; sb.t += dt; sb.vy -= 6.5 * dt;
    sb.m.position.x += sb.vx * dt; sb.m.position.y += sb.vy * dt; sb.m.position.z += sb.vz * dt;
    let hit = sb.m.position.y <= 0.15 || sb.t > 1.8;
    if (!hit && sb.fromId !== 'me' && Math.hypot(sb.m.position.x - pos.x, sb.m.position.z - pos.z) < 0.55) {
      hit = true; bubble('me', '❄️ 앗, 차가워!');
      if (fp) toast('❄️ 앗, 차가워! 눈덩이에 맞았어요'); // 1인칭에서는 내 말풍선이 안 보인다
    }
    if (!hit) {
      for (const [id, o] of others) if (id !== sb.fromId && Math.hypot(sb.m.position.x - o.x, sb.m.position.z - o.z) < 0.55) { hit = true; bubble(id, '❄️ 앗!'); break; }
    }
    if (hit) { scene.remove(sb.m); sb.m.geometry.dispose(); sb.m.material.dispose(); snowballs.splice(k, 1); }
  }
  // 산타 썰매 비행
  if (santaT >= 0 && santaObj) {
    santaT += dt;
    const p = santaT / 7.5;
    if (p >= 1) { santaT = -1; santaObj.visible = false; }
    else {
      const sx = -26 + p * 52, sz = -12 + Math.sin(p * Math.PI) * 7, sy = 11.5 + Math.sin(p * Math.PI * 2) * 1.4;
      santaObj.position.set(sx, sy, sz);
      santaObj.rotation.y = Math.atan2(Math.cos(p * Math.PI) * 7 * Math.PI, 52);
    }
  }
  // 점등식 조명·후광·순차 점등
  if (ceremony) {
    ceremony.t += dt;
    if (ceremony.phase === 'dim') {
      const k = Math.max(0.22, 1 - 0.78 * Math.min(1, ceremony.t / 1.8));
      setAmbientBright(k);
      treeLight.intensity = 2.2 * k;
    } else if (ceremony.phase === 'lit') {
      const t = ceremony.t;
      tree.cascade = Math.min(1, t / 0.85);
      treeLight.intensity = t < 1.0 ? 8.5 - 3.9 * t : 4.6;
      if (t < 1.4) {
        halo.scale.setScalar(1 + t * 5.2);
        halo.position.y = 0.6 + t * 2.5;
        halo.material.opacity = Math.max(0, 0.85 * (1 - t / 1.4));
      } else { halo.material.opacity = 0; }
      if (t > 2.2) {
        const b = Math.min(1, 0.22 + 0.78 * ((t - 2.2) / 2.4));
        setAmbientBright(b);
        if (b >= 1) { ceremony = null; tree.cascade = 1; }
      }
    }
  }
  // 로켓 & 폭죽
  if (skyFlash.intensity > 0) skyFlash.intensity = Math.max(0, skyFlash.intensity - dt * 9);
  for (let k = rockets.length - 1; k >= 0; k--) {
    const r = rockets[k]; r.t += dt;
    const p = Math.min(1, r.t / r.dur), e = 1 - Math.pow(1 - p, 2);
    r.m.position.set(r.sx + (r.tx - r.sx) * p, r.sy + (r.ty - r.sy) * e, r.sz + (r.tz - r.sz) * p);
    if (p >= 1) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); rockets.splice(k, 1); burst(r.tx, r.ty, r.tz, true); }
  }
  for (let k = bursts.length - 1; k >= 0; k--) {
    const b = bursts[k], a = b.pts.geometry.attributes.position.array; b.t += dt;
    for (let i = 0; i < a.length; i += 3) { b.v[i] *= 0.985; b.v[i + 2] *= 0.985; b.v[i + 1] -= 2.8 * dt; a[i] += b.v[i] * dt; a[i + 1] += b.v[i + 1] * dt; a[i + 2] += b.v[i + 2] * dt; }
    b.pts.geometry.attributes.position.needsUpdate = true; b.pts.material.opacity = Math.max(0, 1 - b.t / b.life);
    if (b.t > b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(k, 1); }
  }
  // 전구 애니메이션
  if (tree.lit) {
    bulbTick += dt;
    if (bulbTick > 0.08) { bulbTick = 0; paintTreeBulbs(now / 1000); }
    tree.starMesh.rotation.y += dt * 0.9;
  }
  // 눈사람이 쑥 자라남, 선물 찾기
  for (const o of menObj.values()) {
    if (o.grow >= 1) continue;
    o.grow = Math.min(1, o.grow + dt / 0.9);
    const t = o.grow - 1; o.g.scale.setScalar(Math.max(0.01, 1 + 2.70158 * t * t * t + 1.70158 * t * t)); // 살짝 넘쳤다 돌아오기
  }
  tickHunt(dt, now);
  camAt.lerp(new THREE.Vector3(pos.x * 0.85, 0, pos.z * 0.85), Math.min(1, dt * 4));
  const far = innerWidth < innerHeight ? 1.25 : 1;
  camera.position.set(camAt.x, 9.5 * far, camAt.z + 12 * far); camera.lookAt(camAt.x, 1.2, camAt.z);
  if (fp) {
    const c = Math.cos(fpitch);
    eye.position.set(pos.x, EYE_H, pos.z);
    eye.lookAt(pos.x + Math.sin(fy) * c, EYE_H + Math.sin(fpitch), pos.z + Math.cos(fy) * c);
  }
  renderer.render(scene, cam());
  frames++;
}

/* ───────── 시작 ───────── */
rebuildHouses();
renderPlazaTree();
applyPov();
if (!vil.id) $('introP').hidden = false;
else {
  if (member) { vil.register({ roomId: home.id, key: home.key, name: myName, look }); rebuildHouses(); }
  history.replaceState(null, '', location.pathname + location.search + '#vil=' + vil.id);
  connect();
  if (joining) joinT = setTimeout(tryJoin, JOIN_WAIT + 800);
}
addEventListener('hashchange', () => location.reload());
requestAnimationFrame(frame);
{ const l = $('loading'); l.classList.add('done'); setTimeout(() => l.remove(), 500); }

window.__vil = {
  get id() { return vil.id; }, get member() { return member; }, get full() { return full; }, get joining() { return joining; },
  get slots() { return vil.slots; }, get mySlot() { return vil.slotOf(home.id); }, get home() { return { ...home }; }, get frames() { return frames; },
  get people() { return sync ? [...sync.people.values()] : []; }, get shown() { return others.size; }, get pos() { return { x: pos.x, z: pos.z }; }, get near() { return near; },
  get snaps() { return vil.index; }, get lit() { return tree.lit; }, get tree() { return vil.tree; },
  get bursts() { return bursts.length + rockets.length; }, get snowballs() { return snowballs.length; }, get santa() { return santaT >= 0; },
  get houses() { return houses.map((h, i) => ({ i, ...statusOf(i), win: !!h && h.win.length > 0 && h.win[0].material === winOn })); },
  where: (id) => (sync ? sync.where(id) : ''), enter, doorOf, walkTo, tap, fx: (k) => { const ok = FX[k](true); if (ok && sync) sync.send({ t: 'fx', k }); return ok; },
  addOrn, setLights, setStar, addWish, throwSnowball,
  get fp() { return fp; }, pov: setPov, aim(y, p = 0.05) { fy = y; fpitch = p; },
  get view() { return { yaw: fy, pitch: fpitch, eye: [eye.position.x, eye.position.y, eye.position.z], meShown: me.root.visible, stick: !$('stick').hidden }; },
  buildSnowman, get men() { return vil.tree.men; }, get menShown() { return menObj.size; },
  huntStart: startHunt, get hunt() { return hunt ? { g: hunt.g, left: hunt.pts.filter((p) => !p.by).length, mine: hunt.mine, pts: hunt.pts.map((p) => [p.x, p.z, p.by]) } : null; },
  fake(n) { for (let k = 0; k < n; k++) vil.register({ roomId: 'fake' + rnd(8), key: rnd(6), name: '이웃' + (k + 1) }); rebuildHouses(); if (sync) sync.roster(); },
};
