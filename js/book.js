// Everything a person saves in Cedar, kept as one "book" that two devices can merge.
// Each entry carries the time it changed. Removing something leaves a dated marker, so it doesn't come back from another device.
(() => {
  'use strict';

  const B = window.CedarBible;
  const KINDS = ['saved', 'read', 'notes', 'marks'];
  const COLORS = ['yellow', 'green', 'blue', 'pink'];
  const empty = () => ({ saved: {}, read: {}, notes: {}, marks: {} });
  const time = v => Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 1;
  const when = e => Array.isArray(e) ? e[1] : e.updated;
  const goodId = id => typeof id === 'string' && id.length > 0 && id.length <= 100 && id !== '__proto__';

  // Accepts anything and keeps only what is well formed.
  function clean(raw) {
    const out = empty();
    const each = (kind, take) => {
      const from = raw?.[kind];
      if (!from || typeof from !== 'object' || Array.isArray(from)) return;
      for (const [id, e] of Object.entries(from)) { const good = goodId(id) && take(e, id); if (good) out[kind][id] = good; }
    };
    each('saved', e => Array.isArray(e) && [e[0] ? 1 : 0, time(e[1])]);
    each('read', e => Array.isArray(e) && [e[0] ? 1 : 0, time(e[1])]);
    each('marks', (e, id) => Array.isArray(e) && B.fromKey(id)?.vs.length === 1 && [COLORS.includes(e[0]) ? e[0] : '', time(e[1])]);
    each('notes', e => e && typeof e === 'object' && (typeof e.text === 'string' && e.text.trim() ? {
      text: e.text, ...(goodId(e.storyId) ? { storyId: e.storyId } : {}), ...(B.fromKey(e.ref) ? { ref: e.ref } : {}), updated: time(e.updated)
    } : { gone: 1, updated: time(e.updated) }));
    return out;
  }

  // Newest entry wins. A tie is settled the same way on every device.
  const newer = (a, b) => !a || when(b) > when(a) || (when(b) === when(a) && JSON.stringify(b) > JSON.stringify(a));
  function merge(a, b) {
    const out = empty();
    for (const k of KINDS) {
      Object.assign(out[k], a[k]);
      for (const [id, e] of Object.entries(b[k])) if (newer(out[k][id], e)) out[k][id] = e;
    }
    return out;
  }

  // The first time a device meets an account, two different notes on one story are both kept.
  function join(local, remote, now) {
    const out = merge(local, remote);
    for (const [id, a] of Object.entries(local.notes)) {
      const b = remote.notes[id];
      if (a.gone || !b || b.gone || a.text === b.text) continue;
      const text = a.text.includes(b.text) ? a.text : b.text.includes(a.text) ? b.text : `${b.text}\n\n${a.text}`;
      if (text !== b.text) out.notes[id] = { ...b, text, updated: Math.max(now, b.updated + 1, a.updated + 1) };
      else out.notes[id] = b;
    }
    return out;
  }

  const same = (a, b) => KINDS.every(k => {
    const ids = Object.keys(a[k]);
    return ids.length === Object.keys(b[k]).length && ids.every(id => b[k][id] && JSON.stringify(a[k][id]) === JSON.stringify(b[k][id]));
  });

  window.CedarBook = { empty, clean, merge, join, same };
})();
