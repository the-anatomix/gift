// 마을: 친구들의 집을 8채까지 하나로 묶는다. 서버 없이 이 기기(localStorage)와 친구 브라우저끼리만 주고받는다.
//
// 마을 (v = { id, slots, tree })
// id = 마을 이름(#vil=이름 링크로 나눈다). 한 번 들어온 마을은 기기에 남아 다음부터는 링크 없이 "마을" 단추로 간다.
// slots = 집 자리 8칸(0~7). 한 칸 = { slot, roomId, key, name, look, style, updatedAt, since }
// tree = 광장 중앙 공용 트리 상태 { updatedAt, lit, lights, star, aurora, orns: [{ id, k, y, a }], wishes: [{ id, by, text, at }], men: [{ id, x, z, f, n, by, at }] }
//   men = 광장에 세운 눈사람(SNOWMAN_MAX 개까지, 넘으면 오래된 것부터 녹는다). f = 바라보는 쪽, n = 2단·3단
// 집 사본 (snaps = { roomId: { at, name, state } })
// 마지막으로 받은 그 집의 모습(state.js 의 serialize). 주인이 없을 때 구경 전용으로 들어가는 데 쓴다.
//
// 광장 채널 (openRoom(NET, 'vil-' + id, …, { cap: 8 })): 손님은 주인하고만 이어지고, 주인이 모두에게 전해 준다.
import { openRoom } from './net.js';

export const VIL_MAX = 8;
export const VIL_RE = /^[a-z0-9]{6,20}$/;
export const PTREE_MAX = 60;
export const WISH_MAX = 30;
export const SNOWMAN_MAX = 12;
const ROOM = /^[a-z0-9]{6,20}$/, KEY = /^[a-z0-9]{4,12}$/;
const SNAP_MAX = 150000;
const LIGHT_MODES = new Set(['multi', 'warm', 'ice', 'twinkle', 'wave']);
const STAR_MODES = new Set(['gold', 'silver', 'ruby', 'ice']);
const ORN_KINDS = new Set(['ballR', 'ballG', 'ballB', 'ballP', 'star', 'bell', 'candy', 'ribbon', 'snow', 'gift']);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n) : '');
const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };
export const styleOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 8; };

function defTree() {
  return { updatedAt: 0, lit: false, lights: 'multi', star: 'gold', aurora: true, orns: [], wishes: [], men: [] };
}

function cleanTree(raw) {
  const base = defTree();
  if (!raw || typeof raw !== 'object') return base;
  const seenO = new Set(), orns = [];
  if (Array.isArray(raw.orns)) {
    for (const o of raw.orns) {
      if (orns.length >= PTREE_MAX) break;
      if (!o || typeof o !== 'object') continue;
      const id = str(o.id, 16);
      if (!id || seenO.has(id) || !ORN_KINDS.has(o.k)) continue;
      const y = Number(o.y), a = Number(o.a);
      if (!Number.isFinite(y) || y < 1.0 || y > 6.2 || !Number.isFinite(a)) continue;
      seenO.add(id);
      orns.push({ id, k: o.k, y: Math.round(y * 100) / 100, a: Math.round(a * 1000) / 1000 });
    }
  }
  const seenW = new Set(), wishes = [];
  if (Array.isArray(raw.wishes)) {
    for (const w of raw.wishes) {
      if (wishes.length >= WISH_MAX) break;
      if (!w || typeof w !== 'object') continue;
      const id = str(w.id, 16), text = str(w.text, 40).trim();
      if (!id || seenW.has(id) || !text) continue;
      seenW.add(id);
      wishes.push({ id, by: str(w.by, 12) || '이웃', text, at: num(w.at) });
    }
  }
  const seenM = new Set(), men = [];
  if (Array.isArray(raw.men)) {
    for (const m of raw.men.slice(-SNOWMAN_MAX)) {
      if (!m || typeof m !== 'object') continue;
      const id = str(m.id, 16), x = Number(m.x), z = Number(m.z), f = Number(m.f);
      if (!id || seenM.has(id) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      const r = Math.hypot(x, z);
      if (r < 2.8 || r > 18) continue;
      seenM.add(id);
      men.push({ id, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, f: Number.isFinite(f) ? Math.round(f * 100) / 100 : 0, n: m.n === 2 ? 2 : 3, by: str(m.by, 12) || '이웃', at: num(m.at) });
    }
  }
  return {
    updatedAt: num(raw.updatedAt),
    lit: raw.lit === true,
    lights: LIGHT_MODES.has(raw.lights) ? raw.lights : 'multi',
    star: STAR_MODES.has(raw.star) ? raw.star : 'gold',
    aurora: raw.aurora !== false,
    orns,
    wishes,
    men,
  };
}

function cleanSlot(e, i) {
  if (!e || typeof e !== 'object' || !ROOM.test(e.roomId || '')) return null;
  const slot = Number.isInteger(e.slot) ? e.slot : i;
  if (!(slot >= 0 && slot < VIL_MAX)) return null;
  const look = e.look && typeof e.look === 'object' && JSON.stringify(e.look).length < 600 ? e.look : null;
  return { slot, roomId: e.roomId, key: KEY.test(e.key || '') ? e.key : '', name: str(e.name, 12), look, style: Number.isInteger(e.style) && e.style >= 0 && e.style < 8 ? e.style : styleOf(e.roomId), updatedAt: num(e.updatedAt), since: num(e.since) };
}
const first = (a, b) => (a.since !== b.since ? (a.since < b.since ? a : b) : a.roomId < b.roomId ? a : b);

// K = { store, key(k) }
export function makeVil(K) {
  const VK = K.key('vil'), SK = K.key('vsnap');
  let v = (() => {
    const d = K.store.get(VK);
    if (!d || typeof d !== 'object' || !VIL_RE.test(d.id || '')) return null;
    const slots = new Array(VIL_MAX).fill(null);
    for (const [i, e] of (Array.isArray(d.slots) ? d.slots : []).entries()) { const c = cleanSlot(e, i); if (c && !slots[c.slot]) slots[c.slot] = c; }
    return { id: d.id, slots, tree: cleanTree(d.tree) };
  })();
  let pend = false;
  const save = () => { if (pend) return; if (v) K.store.set(VK, v); else K.store.del(VK); };
  let snaps = (() => { const d = K.store.get(SK); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; })();
  function saveSnaps() {
    for (;;) {
      try { localStorage.setItem(SK, JSON.stringify(snaps)); return true; } catch (e) {
        const ids = Object.keys(snaps).sort((a, b) => snaps[a].at - snaps[b].at);
        if (!ids.length) return false;
        delete snaps[ids[0]];
      }
    }
  }

  const api = {
    get id() { return v ? v.id : ''; },
    get slots() { return v ? v.slots.map((e) => (e ? { ...e } : null)) : new Array(VIL_MAX).fill(null); },
    get count() { return v ? v.slots.filter(Boolean).length : 0; },
    get tree() { const t = v ? v.tree : defTree(); return { ...t, orns: t.orns.map((o) => ({ ...o })), wishes: t.wishes.map((w) => ({ ...w })), men: t.men.map((m) => ({ ...m })) }; },
    use(id, keep = false) {
      if (!VIL_RE.test(id || '')) return false;
      if (!v || v.id !== id) v = { id, slots: new Array(VIL_MAX).fill(null), tree: defTree() };
      pend = keep;
      save();
      return true;
    },
    saved: () => { const d = K.store.get(VK); return !!d && d.id === (v && v.id); },
    commit() { pend = false; save(); },
    forget() { v = null; pend = false; save(); },
    slotOf: (roomId) => (v ? v.slots.findIndex((e) => e && e.roomId === roomId) : -1),
    entry: (i) => (v && v.slots[i] ? { ...v.slots[i] } : null),
    register(me) {
      if (!v || !ROOM.test(me.roomId || '')) return -1;
      const now = Date.now();
      let i = api.slotOf(me.roomId);
      if (i < 0) { i = v.slots.findIndex((e) => !e); if (i < 0) return -1; v.slots[i] = { slot: i, roomId: me.roomId, key: '', name: '', look: null, style: styleOf(me.roomId), updatedAt: 0, since: now }; }
      const e = v.slots[i], name = str(me.name, 12), key = KEY.test(me.key || '') ? me.key : '', look = me.look || null;
      if (e.name !== name || e.key !== key || JSON.stringify(e.look) !== JSON.stringify(look) || !e.updatedAt) { Object.assign(e, { name, key, look, updatedAt: now }); save(); }
      return i;
    },
    merge(list) {
      if (!v || !Array.isArray(list)) return false;
      let changed = false;
      for (const [i, raw] of list.slice(0, VIL_MAX).entries()) {
        const e = cleanSlot(raw, i);
        if (!e) continue;
        const mine = v.slots[e.slot];
        if (!mine) {
          const j = api.slotOf(e.roomId);
          if (j >= 0) { if (first(v.slots[j], e) === v.slots[j]) continue; v.slots[j] = null; }
          v.slots[e.slot] = e; changed = true;
        } else if (mine.roomId === e.roomId) {
          if (e.updatedAt > mine.updatedAt) { v.slots[e.slot] = { ...e, since: Math.min(mine.since || e.since, e.since || mine.since) }; changed = true; }
        } else if (first(mine, e) === e) {
          const j = api.slotOf(e.roomId);
          if (j >= 0) v.slots[j] = null;
          v.slots[e.slot] = e; changed = true;
        }
      }
      if (changed) save();
      return changed;
    },
    same: (list) => JSON.stringify((v ? v.slots : []).map((e) => (e ? [e.roomId, e.updatedAt] : 0))) === JSON.stringify((Array.isArray(list) ? list : []).slice(0, VIL_MAX).map((e, i) => { const c = cleanSlot(e, i); return c ? [c.roomId, c.updatedAt] : 0; })),

    // 광장 공용 트리 상태 수정·병합
    setTree(fn) {
      if (!v) return null;
      const cur = api.tree;
      const next = typeof fn === 'function' ? fn(cur) : { ...cur, ...fn };
      const cleaned = cleanTree({ ...next, updatedAt: Math.max(Date.now(), v.tree.updatedAt + 1) });
      v.tree = cleaned;
      save();
      return api.tree;
    },
    mergeTree(raw) {
      if (!v || !raw || typeof raw !== 'object') return false;
      const c = cleanTree(raw);
      if (!(c.updatedAt > v.tree.updatedAt)) return false;
      v.tree = c;
      save();
      return true;
    },

    // 집 사본
    snap: (roomId) => (snaps[roomId] && snaps[roomId].state ? { ...snaps[roomId] } : null),
    get index() { const o = {}; for (const [id, s] of Object.entries(snaps)) o[id] = s.at; return o; },
    putSnap(s) {
      if (!s || typeof s !== 'object' || !ROOM.test(s.roomId || '') || !s.state || typeof s.state !== 'object') return false;
      const at = num(s.at), old = snaps[s.roomId];
      if (old && old.at >= at) return false;
      const state = s.state;
      let size = 0; try { size = JSON.stringify(state).length; } catch (_) { return false; }
      if (size > SNAP_MAX) return false;
      snaps[s.roomId] = { at, name: str(s.name, 12), state };
      const ids = Object.keys(snaps);
      if (ids.length > 20) for (const id of ids.filter((x) => api.slotOf(x) < 0 && x !== s.roomId).sort((a, b) => snaps[a].at - snaps[b].at).slice(0, ids.length - 20)) delete snaps[id];
      return saveSnaps() && !!snaps[s.roomId];
    },
    putOwn(roomId, state, name) {
      if (!state || !ROOM.test(roomId || '')) return null;
      const old = snaps[roomId];
      if (old && JSON.stringify(old.state) === JSON.stringify(state)) { if (name && old.name !== name) { old.name = str(name, 12); saveSnaps(); } return { roomId, ...old }; }
      const s = { roomId, at: Math.max(Date.now(), old ? old.at + 1 : 0), name, state };
      return api.putSnap(s) ? s : null;
    },
  };
  return api;
}

/* ───────── 광장 채널 ───────── */
export function vilSync(vil, o) {
  const Q = new URLSearchParams(location.search), OPT = { cap: VIL_MAX };
  { const m = /^localhost:(\d{2,5})$/.exec(Q.get('broker') || ''); if (m) OPT.broker = { host: 'localhost', port: +m[1] }; }
  const people = new Map();
  const ppl = new Map();
  let link = null, role = null, gen = 0, closed = false, retryT = 0, sentOwn = 0;
  const OKT = new Set(['hi', 'roster', 'ptree', 'have', 'snap', 'pos', 'say', 'emo', 'fx', 'snow', 'hunt', 'grab', 'bye']);
  const put = (m, to) => { if (link) link.send(m, to); };
  function send(m) {
    if (!link) return;
    if (role === 'host') { if (m.to && m.to !== 'h') put({ ...m, id: 'h' }, m.to); else if (!m.to) put({ ...m, id: 'h' }); }
    else if (role === 'guest') put(m);
  }
  const hello = () => send({ t: 'hi', p: o.me() });
  const roster = (to) => send({ t: 'roster', slots: vil.slots, ...(to ? { to } : {}) });
  const ptree = (to) => send({ t: 'ptree', tree: vil.tree, ...(to ? { to } : {}) });
  const have = (to) => send({ t: 'have', idx: vil.index, ...(to ? { to } : {}) });
  function ownSnap() { const s = o.own(); if (s && s.at > sentOwn) { sentOwn = s.at; return s; } return null; }
  function greet(to) { roster(to); if (vil.tree.updatedAt > 0) ptree(to); have(to); const s = o.own(); if (s) send({ t: 'snap', s, to }); }

  function got(m, from) {
    if (!m || typeof m !== 'object' || !OKT.has(m.t)) return;
    if (m.t === 'hi') {
      if (!m.p || typeof m.p !== 'object') return;
      const fresh = !people.has(from);
      people.set(from, m.p);
      if (fresh) greet(from);
      o.people();
    } else if (m.t === 'bye') { if (people.delete(from)) o.people(); }
    else if (m.t === 'roster') {
      if (vil.merge(m.slots)) o.roster();
      if (!vil.same(m.slots)) roster(from);
    } else if (m.t === 'ptree') {
      const inAt = m.tree && Number.isFinite(m.tree.updatedAt) ? m.tree.updatedAt : 0;
      if (vil.mergeTree(m.tree)) { if (o.ptree) o.ptree(); }
      else if (vil.tree.updatedAt > inAt) ptree(from);
    } else if (m.t === 'have') {
      const idx = m.idx && typeof m.idx === 'object' ? m.idx : {};
      for (const [id, at] of Object.entries(vil.index)) if (!(idx[id] >= at)) { const s = vil.snap(id); if (s) send({ t: 'snap', s: { roomId: id, ...s }, to: from }); }
    } else if (m.t === 'snap') { if (vil.putSnap(m.s)) o.snap(m.s, from); }
    else o.msg(m, from);
  }

  function start() {
    const my = ++gen;
    clearTimeout(retryT);
    if (link) { try { link.close(); } catch (_) { /* 무시 */ } }
    link = null; role = null; people.clear(); ppl.clear(); o.people();
    openRoom(o.net, 'vil-' + o.vid, {
      role(r) { if (my !== gen) return; role = r; if (r === 'host') { o.up('host'); } },
      open() { if (my !== gen) return; o.up('guest'); hello(); roster(); if (vil.tree.updatedAt > 0) ptree(); have(); },
      join() {},
      leave(pid) { if (my !== gen) return; ppl.delete(pid); put({ t: 'gone', id: pid }); if (people.delete(pid)) o.people(); },
      msg(m, pid) {
        if (my !== gen || !m || typeof m !== 'object') return;
        if (role === 'host') {
          if (!OKT.has(m.t)) return;
          if (m.t === 'hi') {
            if (!m.p || typeof m.p !== 'object') return;
            const fresh = !ppl.has(pid);
            ppl.set(pid, m.p);
            if (fresh) { put({ t: 'hi', p: o.me(), id: 'h' }, pid); for (const [id, p] of ppl) if (id !== pid) put({ t: 'hi', p, id }, pid); }
          }
          if (m.t === 'pos' && ppl.has(pid)) { const p = ppl.get(pid); p.x = m.x; p.z = m.z; }
          if (m.t === 'bye') ppl.delete(pid);
          const fwd = { ...m, id: pid };
          if (m.to && m.to !== 'h') put(fwd, m.to);
          else if (!m.to) for (const id of ppl.keys()) if (id !== pid) put(fwd, id);
          if (!m.to || m.to === 'h') got(m, pid);
        } else {
          if (m.t === 'gone') { if (people.delete(m.id)) o.people(); return; }
          got(m, m.id || 'h');
        }
      },
      close() { if (my !== gen || closed) return; link = null; role = null; people.clear(); o.people(); retryT = setTimeout(start, 400 + Math.random() * 900); },
      full() { if (my !== gen) return; o.full && o.full(); },
    }, OPT).then((h) => { if (my !== gen || closed) { try { h.close(); } catch (_) { /* 무시 */ } return; } link = h; });
  }
  start();
  const bye = () => { if (closed) return; send({ t: 'bye' }); };
  addEventListener('pagehide', bye);

  return {
    send, people,
    get role() { return role; },
    where(roomId) { let w = ''; for (const p of people.values()) if (p && p.roomId === roomId) { if (p.where === 'home') return 'home'; w = 'plaza'; } return w; },
    hello, roster: () => roster(),
    pushTree: () => ptree(),
    pushOwn() { const s = ownSnap(); if (s) send({ t: 'snap', s }); },
    close() { bye(); closed = true; clearTimeout(retryT); removeEventListener('pagehide', bye); if (link) { try { link.close(); } catch (_) { /* 무시 */ } } link = null; },
  };
}
