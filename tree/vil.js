// 마을: 친구들의 집을 8채까지 하나로 묶는다. 서버 없이 이 기기(localStorage)와 친구 브라우저끼리만 주고받는다.
//
// 마을 (v = { id, slots })
//   id = 마을 이름(#vil=이름 링크로 나눈다). 한 번 들어온 마을은 기기에 남아 다음부터는 링크 없이 "마을" 단추로 간다.
//   slots = 집 자리 8칸(0~7). 한 칸 = { slot, roomId, key, name, look, style, updatedAt, since }
//     roomId·key = 그 집(hood.js 의 내 집) 주소와 열쇠, name·look = 집주인의 닉네임과 캐릭터, style = 집 외관 색,
//     updatedAt = 이 칸을 마지막으로 고친 때(더 새것을 쓴다), since = 처음 자리를 잡은 때(같은 칸을 둘이 잡으면 먼저 잡은 쪽).
//   8칸이 다 차면 새 집은 들어오지 못한다(남의 칸을 덮어쓰지 않는다).
// 집 사본 (snaps = { roomId: { at, name, state } })
//   마지막으로 받은 그 집의 모습(state.js 의 serialize). 주인이 없을 때 구경 전용으로 들어가는 데 쓴다.
//   사진 같은 큰 것은 원래 상태에 지문만 있어 따로 싣지 않는다. 너무 크면 버리고, 저장 공간이 모자라면 오래된 사본부터 지운다.
//
// 광장 채널 (openRoom(NET, 'vil-' + id, …, { cap: 8 })): 손님은 주인하고만 이어지고, 주인이 모두에게 전해 준다.
//   서로  { t: 'hi', p }            나 여기 있어요. p = { slot, roomId, name, look, where: 'plaza' | 'home', x, z }
//   주인  { t: 'gone', id }          그 사람이 나갔다
//   서로  { t: 'roster', slots }     마을 명단. 받은 쪽은 합치고, 합친 결과가 받은 것과 다르면 자기 것을 다시 보낸다
//   서로  { t: 'have', idx, to }     가진 집 사본의 때 { roomId: at }. 받은 쪽은 더 새 사본을 to 로 보내 준다
//   서로  { t: 'snap', s, to }       집 사본 하나 s = { roomId, at, name, state }. to 가 없으면 모두에게
//   서로  { t: 'pos' | 'say' | 'emo' | 'fx', … }   광장 놀이(village.js 가 다룬다)
//   주인이 전해 줄 때는 누가 보냈는지 id 를 붙인다(주인 자신은 'h'). to 가 있으면 그 사람에게만 전한다.
import { openRoom } from './net.js';

export const VIL_MAX = 8;
export const VIL_RE = /^[a-z0-9]{6,20}$/;
const ROOM = /^[a-z0-9]{6,20}$/, KEY = /^[a-z0-9]{4,12}$/;
const SNAP_MAX = 150000; // 사본 하나의 최대 크기(글자 수). 넘으면 싣지 않는다
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n) : '');
const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
export const rnd = (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); };
// 집 외관 색은 집 주소로 정한다 (누가 봐도 같은 색)
export const styleOf = (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 8; };

function cleanSlot(e, i) {
  if (!e || typeof e !== 'object' || !ROOM.test(e.roomId || '')) return null;
  const slot = Number.isInteger(e.slot) ? e.slot : i;
  if (!(slot >= 0 && slot < VIL_MAX)) return null;
  const look = e.look && typeof e.look === 'object' && JSON.stringify(e.look).length < 600 ? e.look : null;
  return { slot, roomId: e.roomId, key: KEY.test(e.key || '') ? e.key : '', name: str(e.name, 12), look, style: Number.isInteger(e.style) && e.style >= 0 && e.style < 8 ? e.style : styleOf(e.roomId), updatedAt: num(e.updatedAt), since: num(e.since) };
}
// 같은 칸을 두 집이 잡았으면 먼저 잡은 쪽, 같은 때면 주소가 앞서는 쪽
const first = (a, b) => (a.since !== b.since ? (a.since < b.since ? a : b) : a.roomId < b.roomId ? a : b);

// K = { store, key(k) }
export function makeVil(K) {
  const VK = K.key('vil'), SK = K.key('vsnap');
  let v = (() => {
    const d = K.store.get(VK);
    if (!d || typeof d !== 'object' || !VIL_RE.test(d.id || '')) return null;
    const slots = new Array(VIL_MAX).fill(null);
    for (const [i, e] of (Array.isArray(d.slots) ? d.slots : []).entries()) { const c = cleanSlot(e, i); if (c && !slots[c.slot]) slots[c.slot] = c; }
    return { id: d.id, slots };
  })();
  let pend = false; // 링크로 와서 아직 자리를 받기 전: 기기에 적지 않는다 (꽉 찬 마을이면 그대로 잊는다)
  const save = () => { if (pend) return; if (v) K.store.set(VK, v); else K.store.del(VK); };
  let snaps = (() => { const d = K.store.get(SK); return d && typeof d === 'object' && !Array.isArray(d) ? d : {}; })();
  // 사본을 남긴다. 저장 공간이 모자라면(QuotaExceededError) 오래된 사본부터 지우고 다시 해 본다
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
    // 마을에 들어간다(이 기기에 적는다). 다른 마을이었으면 명단을 새로 시작한다. keep = 아직 적지 않고 머릿속에만 둔다
    use(id, keep = false) {
      if (!VIL_RE.test(id || '')) return false;
      if (!v || v.id !== id) v = { id, slots: new Array(VIL_MAX).fill(null) };
      pend = keep;
      save();
      return true;
    },
    saved: () => { const d = K.store.get(VK); return !!d && d.id === (v && v.id); },
    commit() { pend = false; save(); },
    forget() { v = null; pend = false; save(); },
    slotOf: (roomId) => (v ? v.slots.findIndex((e) => e && e.roomId === roomId) : -1),
    entry: (i) => (v && v.slots[i] ? { ...v.slots[i] } : null),
    // 내 집을 빈 자리에 적는다(이미 있으면 이름·모습만 고친다). 돌려주는 값 = 자리 번호, 꽉 찼으면 -1
    register(me) {
      if (!v || !ROOM.test(me.roomId || '')) return -1;
      const now = Date.now();
      let i = api.slotOf(me.roomId);
      if (i < 0) { i = v.slots.findIndex((e) => !e); if (i < 0) return -1; v.slots[i] = { slot: i, roomId: me.roomId, key: '', name: '', look: null, style: styleOf(me.roomId), updatedAt: 0, since: now }; }
      const e = v.slots[i], name = str(me.name, 12), key = KEY.test(me.key || '') ? me.key : '', look = me.look || null;
      if (e.name !== name || e.key !== key || JSON.stringify(e.look) !== JSON.stringify(look) || !e.updatedAt) { Object.assign(e, { name, key, look, updatedAt: now }); save(); }
      return i;
    },
    // 받은 명단을 합친다. 돌려주는 값 = 바뀌었는지
    merge(list) {
      if (!v || !Array.isArray(list)) return false;
      let changed = false;
      for (const [i, raw] of list.slice(0, VIL_MAX).entries()) {
        const e = cleanSlot(raw, i);
        if (!e) continue;
        const mine = v.slots[e.slot];
        if (!mine) { // 빈 칸: 같은 집이 다른 칸에 있으면 먼저 잡은 쪽만 남긴다
          const j = api.slotOf(e.roomId);
          if (j >= 0) { if (first(v.slots[j], e) === v.slots[j]) continue; v.slots[j] = null; }
          v.slots[e.slot] = e; changed = true;
        } else if (mine.roomId === e.roomId) { // 같은 집: 더 새로 고친 것
          if (e.updatedAt > mine.updatedAt) { v.slots[e.slot] = { ...e, since: Math.min(mine.since || e.since, e.since || mine.since) }; changed = true; }
        } else if (first(mine, e) === e) { // 같은 칸을 다른 집이 먼저 잡았다: 그 집에 자리를 내준다 (밀려난 집은 스스로 다른 칸을 찾는다)
          const j = api.slotOf(e.roomId);
          if (j >= 0) v.slots[j] = null;
          v.slots[e.slot] = e; changed = true;
        }
      }
      if (changed) save();
      return changed;
    },
    same: (list) => JSON.stringify((v ? v.slots : []).map((e) => (e ? [e.roomId, e.updatedAt] : 0))) === JSON.stringify((Array.isArray(list) ? list : []).slice(0, VIL_MAX).map((e, i) => { const c = cleanSlot(e, i); return c ? [c.roomId, c.updatedAt] : 0; })),

    // 집 사본
    snap: (roomId) => (snaps[roomId] && snaps[roomId].state ? { ...snaps[roomId] } : null),
    get index() { const o = {}; for (const [id, s] of Object.entries(snaps)) o[id] = s.at; return o; },
    // 더 새 사본이면 남긴다. 돌려주는 값 = 남겼는지
    putSnap(s) {
      if (!s || typeof s !== 'object' || !ROOM.test(s.roomId || '') || !s.state || typeof s.state !== 'object') return false;
      const at = num(s.at), old = snaps[s.roomId];
      if (old && old.at >= at) return false;
      const state = s.state;
      let size = 0; try { size = JSON.stringify(state).length; } catch (_) { return false; }
      if (size > SNAP_MAX) return false;
      snaps[s.roomId] = { at, name: str(s.name, 12), state };
      // 이 마을에 없는 집의 사본은 20채까지만 둔다
      const ids = Object.keys(snaps);
      if (ids.length > 20) for (const id of ids.filter((x) => api.slotOf(x) < 0 && x !== s.roomId).sort((a, b) => snaps[a].at - snaps[b].at).slice(0, ids.length - 20)) delete snaps[id];
      return saveSnaps() && !!snaps[s.roomId];
    },
    // 내 집 사본: 모습이 달라졌을 때만 새 때를 붙인다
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
// o = { net, vid, me(): 내 p, own(): 내 집 사본 | null, people(), roster(), snap(s, from), msg(m, from), up(role) }
// 돌려주는 값 = { send(m), people: Map(id → p), where(roomId), pushOwn(), close() }
export function vilSync(vil, o) {
  const Q = new URLSearchParams(location.search), OPT = { cap: VIL_MAX };
  { const m = /^localhost:(\d{2,5})$/.exec(Q.get('broker') || ''); if (m) OPT.broker = { host: 'localhost', port: +m[1] }; }
  const people = new Map();      // 광장(과 집)에 있는 다른 사람들: id → p
  const ppl = new Map();         // 주인만: pid → p
  let link = null, role = null, gen = 0, closed = false, retryT = 0, sentOwn = 0;
  const OKT = new Set(['hi', 'roster', 'have', 'snap', 'pos', 'say', 'emo', 'fx', 'bye']);
  const put = (m, to) => { if (link) link.send(m, to); };
  // 보낸다: 주인은 id 'h' 를 붙여 모두에게(또는 to 에게만), 손님은 주인에게
  function send(m) {
    if (!link) return;
    if (role === 'host') { if (m.to && m.to !== 'h') put({ ...m, id: 'h' }, m.to); else if (!m.to) put({ ...m, id: 'h' }); }
    else if (role === 'guest') put(m);
  }
  const hello = () => send({ t: 'hi', p: o.me() });
  const roster = (to) => send({ t: 'roster', slots: vil.slots, ...(to ? { to } : {}) });
  const have = (to) => send({ t: 'have', idx: vil.index, ...(to ? { to } : {}) });
  function ownSnap() { const s = o.own(); if (s && s.at > sentOwn) { sentOwn = s.at; return s; } return null; }
  // 누가 새로 보이면: 명단, 내가 가진 사본의 때, 내 집 사본을 건넨다
  function greet(to) { roster(to); have(to); const s = o.own(); if (s) send({ t: 'snap', s, to }); }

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
      open() { if (my !== gen) return; o.up('guest'); hello(); roster(); have(); },
      join() { /* "hi" 를 받으면 사람으로 친다 */ },
      leave(pid) { if (my !== gen) return; ppl.delete(pid); put({ t: 'gone', id: pid }); if (people.delete(pid)) o.people(); },
      msg(m, pid) {
        if (my !== gen || !m || typeof m !== 'object') return;
        if (role === 'host') {
          if (!OKT.has(m.t)) return;
          if (m.t === 'hi') {
            if (!m.p || typeof m.p !== 'object') return;
            const fresh = !ppl.has(pid);
            ppl.set(pid, m.p);
            if (fresh) { put({ t: 'hi', p: o.me(), id: 'h' }, pid); for (const [id, p] of ppl) if (id !== pid) put({ t: 'hi', p, id }, pid); } // 새로 온 사람에게 지금 있는 사람들
          }
          if (m.t === 'pos' && ppl.has(pid)) { const p = ppl.get(pid); p.x = m.x; p.z = m.z; }
          if (m.t === 'bye') ppl.delete(pid);
          const fwd = { ...m, id: pid };
          if (m.to && m.to !== 'h') put(fwd, m.to); // 그 사람에게만
          else if (!m.to) for (const id of ppl.keys()) if (id !== pid) put(fwd, id);
          if (!m.to || m.to === 'h') got(m, pid);
        } else {
          if (m.t === 'gone') { if (people.delete(m.id)) o.people(); return; }
          got(m, m.id || 'h');
        }
      },
      close() { if (my !== gen || closed) return; link = null; role = null; people.clear(); o.people(); retryT = setTimeout(start, 400 + Math.random() * 900); }, // 주인이 나갔다: 누군가 새 주인이 된다
      full() { if (my !== gen) return; o.full && o.full(); },
    }, OPT).then((h) => { if (my !== gen || closed) { try { h.close(); } catch (_) { /* 무시 */ } return; } link = h; });
  }
  start();
  const bye = () => { if (closed) return; send({ t: 'bye' }); };
  addEventListener('pagehide', bye);

  return {
    send, people,
    get role() { return role; },
    // 그 집 주인이 지금 어디 있는지: 'home'(집을 열어 둠) | 'plaza'(광장) | ''(없음)
    where(roomId) { let w = ''; for (const p of people.values()) if (p && p.roomId === roomId) { if (p.where === 'home') return 'home'; w = 'plaza'; } return w; },
    hello, roster: () => roster(),
    pushOwn() { const s = ownSnap(); if (s) send({ t: 'snap', s }); },
    close() { bye(); closed = true; clearTimeout(retryT); removeEventListener('pagehide', bye); if (link) { try { link.close(); } catch (_) { /* 무시 */ } } link = null; },
  };
}
