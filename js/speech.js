// What Cedar reads aloud. The app and the recording script both use this, so the voice always matches the page.
// Each list is a set of parts; the app highlights the part being read.
(() => {
  'use strict';
  const B = window.CedarBible;
  const end = (text, zh) => /[.!?。！？”」』]$/.test(text) ? text : text + (zh ? '。' : '.');
  const number = n => { // 1–150 in Chinese, for chapter titles.
    const d = '零一二三四五六七八九', h = Math.floor(n / 100), t = Math.floor(n / 10) % 10, o = n % 10;
    return (h ? d[h] + '百' : '') + (t ? (t === 1 && !h ? '' : d[t]) + '十' : h && o ? '零' : '') + (o ? d[o] : '');
  };
  // The story in one language, or null if the Chinese has not loaded.
  const inChinese = new Map();
  function local(s, zh) {
    const z = zh && window.STORIES_ZH?.[s.id];
    if (!z) return s;
    if (!inChinese.has(s.id)) {
      const [title, who, what, when, why, a, b, c, d, e, f, takeaway, fits, q] = z;
      inChinese.set(s.id, { ...s, title, who, what, when, why, arc: [[a, b], [c, d], [e, f]], takeaway, fits, q });
    }
    return inChinese.get(s.id);
  }
  // 0 opening, 1 key verse, 2-4 the story, 5 takeaway and question.
  function story(raw, zh) {
    const s = local(raw, zh), verse = (window.VERSES[raw.anchor]?.[zh ? 1 : 0] || '').replace(B.NOTE, '');
    return [`${end(s.title, zh)} ${s.what}`, `${zh ? '重點經文。' : 'Key verse.'} ${verse}`, ...s.arc.map(([h, d]) => `${end(h, zh)} ${d}`), `${zh ? '給你。' : 'For you.'} ${s.takeaway} ${s.q}`];
  }
  // 0 the chapter's name, then one part for each printed verse. Verses left out of a translation are silent.
  function chapter(b, c, text, zh) {
    const name = B.name(b, zh ? 'zh' : 'en', true);
    return [zh ? `${name}，第${number(c)}${b === 19 ? '篇' : '章'}。` : b === 19 ? `Psalm ${c}.` : B.BOOKS[b - 1].counts.length === 1 ? `${name}.` : `${name}, chapter ${c}.`,
      ...B.verses(text).map(x => (x.title ? end(x.title, zh) + ' ' : '') + x.text).map(x => x.replace(B.NOTE, ''))];
  }
  // A short name made from the words themselves, so changed text never plays an old recording.
  function key(parts) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (const ch of parts.join('\n')) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  window.CedarSpeech = { local, story, chapter, key };
})();
