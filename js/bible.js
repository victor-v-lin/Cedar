// The Bible itself: book list, reading references, and loading text one book at a time from data/.
(() => {
  'use strict';

  const CACHE = 'cedar-bible-1'; // Same name in sw.js. Raise both when anything in data/ changes.

  // [English name, Chinese name, Chinese short name, verses in each chapter]
  const BOOKS = [
    ["Genesis","創世記","創","31 25 24 26 32 22 24 22 29 32 32 20 18 24 21 16 27 33 38 18 34 24 20 67 34 35 46 22 35 43 55 32 20 31 29 43 36 30 23 23 57 38 34 34 28 34 31 22 33 26"],
    ["Exodus","出埃及記","出","22 25 22 31 23 30 25 32 35 29 10 51 22 31 27 36 16 27 25 26 36 31 33 18 40 37 21 43 46 38 18 35 23 35 35 38 29 31 43 38"],
    ["Leviticus","利未記","利","17 16 17 35 19 30 38 36 24 20 47 8 59 57 33 34 16 30 37 27 24 33 44 23 55 46 34"],
    ["Numbers","民數記","民","54 34 51 49 31 27 89 26 23 36 35 16 33 45 41 50 13 32 22 29 35 41 30 25 18 65 23 31 40 16 54 42 56 29 34 13"],
    ["Deuteronomy","申命記","申","46 37 29 49 33 25 26 20 29 22 32 32 18 29 23 22 20 22 21 20 23 30 25 22 19 19 26 68 29 20 30 52 29 12"],
    ["Joshua","約書亞記","書","18 24 17 24 15 27 26 35 27 43 23 24 33 15 63 10 18 28 51 9 45 34 16 33"],
    ["Judges","士師記","士","36 23 31 24 31 40 25 35 57 18 40 15 25 20 20 31 13 31 30 48 25"],
    ["Ruth","路得記","得","22 23 18 22"],
    ["1 Samuel","撒母耳記上","撒上","28 36 21 22 12 21 17 22 27 27 15 25 23 52 35 23 58 30 24 42 15 23 29 22 44 25 12 25 11 31 13"],
    ["2 Samuel","撒母耳記下","撒下","27 32 39 12 25 23 29 18 13 19 27 31 39 33 37 23 29 33 43 26 22 51 39 25"],
    ["1 Kings","列王紀上","王上","53 46 28 34 18 38 51 66 28 29 43 33 34 31 34 34 24 46 21 43 29 53"],
    ["2 Kings","列王紀下","王下","18 25 27 44 27 33 20 29 37 36 21 21 25 29 38 20 41 37 37 21 26 20 37 20 30"],
    ["1 Chronicles","歷代志上","代上","54 55 24 43 26 81 40 40 44 14 47 40 14 17 29 43 27 17 19 8 30 19 32 31 31 32 34 21 30"],
    ["2 Chronicles","歷代志下","代下","17 18 17 22 14 42 22 18 31 19 23 16 22 15 19 14 19 34 11 37 20 12 21 27 28 23 9 27 36 27 21 33 25 33 27 23"],
    ["Ezra","以斯拉記","拉","11 70 13 24 17 22 28 36 15 44"],
    ["Nehemiah","尼希米記","尼","11 20 32 23 19 19 73 18 38 39 36 47 31"],
    ["Esther","以斯帖記","斯","22 23 15 17 14 14 10 17 32 3"],
    ["Job","約伯記","伯","22 13 26 21 27 30 21 22 35 22 20 25 28 22 35 22 16 21 29 29 34 30 17 25 6 14 23 28 25 31 40 22 33 37 16 33 24 41 30 24 34 17"],
    ["Psalms","詩篇","詩","6 12 8 8 12 10 17 9 20 18 7 8 6 7 5 11 15 50 14 9 13 31 6 10 22 12 14 9 11 12 24 11 22 22 28 12 40 22 13 17 13 11 5 26 17 11 9 14 20 23 19 9 6 7 23 13 11 11 17 12 8 12 11 10 13 20 7 35 36 5 24 20 28 23 10 12 20 72 13 19 16 8 18 12 13 17 7 18 52 17 16 15 5 23 11 13 12 9 9 5 8 28 22 35 45 48 43 13 31 7 10 10 9 8 18 19 2 29 176 7 8 9 4 8 5 6 5 6 8 8 3 18 3 3 21 26 9 8 24 13 10 7 12 15 21 10 20 14 9 6"],
    ["Proverbs","箴言","箴","33 22 35 27 23 35 27 36 18 32 31 28 25 35 33 33 28 24 29 30 31 29 35 34 28 28 27 28 27 33 31"],
    ["Ecclesiastes","傳道書","傳","18 26 22 16 20 12 29 17 18 20 10 14"],
    ["Song of Solomon","雅歌","歌","17 17 11 16 16 13 13 14"],
    ["Isaiah","以賽亞書","賽","31 22 26 6 30 13 25 22 21 34 16 6 22 32 9 14 14 7 25 6 17 25 18 23 12 21 13 29 24 33 9 20 24 17 10 22 38 22 8 31 29 25 28 28 25 13 15 22 26 11 23 15 12 17 13 12 21 14 21 22 11 12 19 12 25 24"],
    ["Jeremiah","耶利米書","耶","19 37 25 31 31 30 34 22 26 25 23 17 27 22 21 21 27 23 15 18 14 30 40 10 38 24 22 17 32 24 40 44 26 22 19 32 21 28 18 16 18 22 13 30 5 28 7 47 39 46 64 34"],
    ["Lamentations","耶利米哀歌","哀","22 22 66 22 22"],
    ["Ezekiel","以西結書","結","28 10 27 17 17 14 27 18 11 22 25 28 23 23 8 63 24 32 14 49 32 31 49 27 17 21 36 26 21 26 18 32 33 31 15 38 28 23 29 49 26 20 27 31 25 24 23 35"],
    ["Daniel","但以理書","但","21 49 30 37 31 28 28 27 27 21 45 13"],
    ["Hosea","何西阿書","何","11 23 5 19 15 11 16 14 17 15 12 14 16 9"],
    ["Joel","約珥書","珥","20 32 21"],
    ["Amos","阿摩司書","摩","15 16 15 13 27 14 17 14 15"],
    ["Obadiah","俄巴底亞書","俄","21"],
    ["Jonah","約拿書","拿","17 10 10 11"],
    ["Micah","彌迦書","彌","16 13 12 13 15 16 20"],
    ["Nahum","那鴻書","鴻","15 13 19"],
    ["Habakkuk","哈巴谷書","哈","17 20 19"],
    ["Zephaniah","西番雅書","番","18 15 20"],
    ["Haggai","哈該書","該","15 23"],
    ["Zechariah","撒迦利亞書","亞","21 13 10 14 11 15 14 23 17 12 17 14 9 21"],
    ["Malachi","瑪拉基書","瑪","14 17 18 6"],
    ["Matthew","馬太福音","太","25 23 17 25 48 34 29 34 38 42 30 50 58 36 39 28 27 35 30 34 46 46 39 51 46 75 66 20"],
    ["Mark","馬可福音","可","45 28 35 41 43 56 37 38 50 52 33 44 37 72 47 20"],
    ["Luke","路加福音","路","80 52 38 44 39 49 50 56 62 42 54 59 35 35 32 31 37 43 48 47 38 71 56 53"],
    ["John","約翰福音","約","51 25 36 54 47 71 53 59 41 42 57 50 38 31 27 33 26 40 42 31 25"],
    ["Acts","使徒行傳","徒","26 47 26 37 42 15 60 40 43 48 30 25 52 28 41 40 34 28 41 38 40 30 35 27 27 32 44 31"],
    ["Romans","羅馬書","羅","32 29 31 25 21 23 25 39 33 21 36 21 14 23 33 27"],
    ["1 Corinthians","哥林多前書","林前","31 16 23 21 13 20 40 13 27 33 34 31 13 40 58 24"],
    ["2 Corinthians","哥林多後書","林後","24 17 18 18 21 18 16 24 15 18 33 21 14"],
    ["Galatians","加拉太書","加","24 21 29 31 26 18"],
    ["Ephesians","以弗所書","弗","23 22 21 32 33 24"],
    ["Philippians","腓立比書","腓","30 30 21 23"],
    ["Colossians","歌羅西書","西","29 23 25 18"],
    ["1 Thessalonians","帖撒羅尼迦前書","帖前","10 20 13 18 28"],
    ["2 Thessalonians","帖撒羅尼迦後書","帖後","12 17 18"],
    ["1 Timothy","提摩太前書","提前","20 15 16 16 25 21"],
    ["2 Timothy","提摩太後書","提後","18 26 17 22"],
    ["Titus","提多書","多","16 15 15"],
    ["Philemon","腓利門書","門","25"],
    ["Hebrews","希伯來書","來","14 18 19 16 14 20 28 13 28 39 40 29 25"],
    ["James","雅各書","雅","27 26 18 17 20"],
    ["1 Peter","彼得前書","彼前","25 25 22 19 14"],
    ["2 Peter","彼得後書","彼後","21 22 18"],
    ["1 John","約翰一書","約一","10 29 24 21 21"],
    ["2 John","約翰二書","約二","13"],
    ["3 John","約翰三書","約三","14"],
    ["Jude","猶大書","猶","25"],
    ["Revelation","啟示錄","啟","20 29 22 11 14 17 17 13 21 11 19 17 18 20 8 21 18 24 21 15 27 21"]
  ].map(([en, zh, short, counts], i) => ({ n: i + 1, en, zh, short, counts: counts.split(' ').map(Number) }));

  /* ---------- references ---------- */
  const squash = s => s.toLowerCase().replace(/[\s.]/g, '');
  const NICK = { mt: 40, mk: 41, lk: 42, jn: 43, ps: 19, sos: 22, songofsongs: 22, rm: 45, phil: 50, jas: 59, phlm: 57, '1jn': 62, '2jn': 63, '3jn': 64 };
  function findBook(text) {
    const q = squash(text);
    if (!q) return 0;
    if (NICK[q]) return NICK[q];
    const hit = BOOKS.find(b => squash(b.en) === q || b.zh === q || b.short === q)
      || BOOKS.find(b => squash(b.en).startsWith(q) || (q.length > 1 && b.zh.startsWith(q)));
    return hit ? hit.n : 0;
  }

  // "Luke 2:1–20; Matt 2:1–12" -> [{ b, c, v, c2, v2 }]. v is 0 when no verse is given.
  function parse(text) {
    let b = 0;
    const out = [];
    for (const part of String(text).split(/[;；]/)) {
      const m = part.trim().match(/^(.*?)\s*(\d+)(?:\s*[:：]\s*(\d+))?(?:\s*[-–—]\s*(\d+)(?:[:：](\d+))?)?$/);
      const name = m ? m[1] : part;
      if (name.trim()) b = findBook(name);
      const book = BOOKS[b - 1];
      if (!book) return [];
      const c = m ? +m[2] : 1;
      const v = m && m[3] ? +m[3] : 0;
      let c2 = c, v2 = v;
      if (m && m[4]) { if (m[5]) { c2 = +m[4]; v2 = +m[5]; } else if (v) v2 = +m[4]; else c2 = +m[4]; }
      if (c < 1 || c2 < c || c2 > book.counts.length || v > book.counts[c - 1]) return [];
      out.push({ b, c, v, c2, v2 });
    }
    return out;
  }

  const name = (b, lang, one) => { const k = BOOKS[b - 1]; return lang === 'zh' ? k.zh : one && b === 19 ? 'Psalm' : k.en; };
  const span = (a, z) => a === z ? `${a}` : `${a}–${z}`;
  function format(refs, lang) {
    let last = 0;
    return refs.map(r => {
      const head = r.b === last ? '' : name(r.b, lang, true) + ' ';
      last = r.b;
      if (!r.v) return head + span(r.c, r.c2);
      return head + (r.c === r.c2 ? `${r.c}:${span(r.v, r.v2)}` : `${r.c}:${r.v}–${r.c2}:${r.v2}`);
    }).join(lang === 'zh' ? '；' : '; ');
  }
  const label = (text, lang) => { const r = lang === 'zh' ? parse(text) : []; return r.length ? format(r, lang) : text; };

  // A set of verses in one chapter, kept as text such as "43.3.16-17,19".
  function runs(list) {
    const out = [];
    for (const v of [...new Set(list)].sort((a, z) => a - z)) {
      const last = out[out.length - 1];
      if (last && last[1] === v - 1) last[1] = v; else out.push([v, v]);
    }
    return out;
  }
  const toKey = (b, c, vs) => `${b}.${c}.${runs(vs).map(([a, z]) => a === z ? a : `${a}-${z}`).join(',')}`;
  function fromKey(key) {
    const m = String(key).match(/^(\d+)\.(\d+)\.(\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$/);
    if (!m) return null;
    const b = +m[1], c = +m[2], max = BOOKS[b - 1]?.counts[c - 1];
    if (!max) return null;
    const vs = [];
    for (const part of m[3].split(',')) {
      const [a, z = a] = part.split('-').map(Number);
      // A few chapters have one verse more in the Chinese text.
      if (a < 1 || z < a || z > max + 1) return null;
      for (let v = a; v <= z; v++) vs.push(v);
    }
    return { b, c, vs };
  }
  const keyLabel = (key, lang) => { const r = fromKey(key); return r ? `${name(r.b, lang, true)} ${r.c}:${runs(r.vs).map(x => span(...x)).join(', ')}` : ''; };

  // The chapter before or after, across books; null at either end of the Bible.
  function step(b, c, by) {
    if (by > 0) return c < BOOKS[b - 1].counts.length ? { b, c: c + 1 } : b < 66 ? { b: b + 1, c: 1 } : null;
    return c > 1 ? { b, c: c - 1 } : b > 1 ? { b: b - 1, c: BOOKS[b - 2].counts.length } : null;
  }

  /* ---------- text ---------- */
  const done = new Map();
  const busy = new Map();
  function get(path) {
    if (done.has(path)) return Promise.resolve(done.get(path));
    if (!busy.has(path)) {
      busy.set(path, fetch(`data/${path}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(d => { done.set(path, d); return d; })
        .finally(() => busy.delete(path)));
    }
    return busy.get(path);
  }
  const load = (version, b) => get(`${version}/${b}`);
  const ready = (version, b) => done.get(`${version}/${b}`);
  const related = b => get(`xref/${b}`);

  // Chapter -> [{ v, end, text, title }]. Some verses are printed joined to the one before.
  function verses(chapter) {
    const out = [];
    chapter.forEach((raw, i) => {
      if (raw === null) { if (out.length) out[out.length - 1].end = i + 1; return; }
      const at = raw.indexOf('\n');
      out.push({ v: i + 1, end: i + 1, text: at < 0 ? raw : raw.slice(at + 1), title: at < 0 ? '' : raw.slice(0, at) });
    });
    return out;
  }
  const NOTE = /（[^（）]*(?:或譯|或作|又作|原文|古卷|下同|或無|或指|或名)[^（）]*）/g; // Translators’ notes inside the Chinese text.
  function plain(version, b, c, vs) {
    const book = ready(version, b);
    if (!book?.[c - 1]) return '';
    return verses(book[c - 1]).filter(x => vs.some(v => v >= x.v && v <= x.end)).map(x => x.text.replace(NOTE, '')).join(version === 'cuv' ? '' : ' ');
  }

  /* ---------- offline ---------- */
  const files = version => BOOKS.flatMap(b => [`data/${version}/${b.n}.json`, `data/xref/${b.n}.json`]);
  async function isSaved(version) {
    if (!('caches' in window)) return false;
    const have = new Set((await (await caches.open(CACHE)).keys()).map(r => new URL(r.url).pathname));
    return files(version).every(f => have.has(new URL(f, location.href).pathname));
  }
  async function save(version, progress) {
    const cache = await caches.open(CACHE);
    const list = files(version);
    let next = 0, finished = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < list.length) {
        const url = list[next++];
        if (!await cache.match(url)) {
          const res = await fetch(url);
          if (!res.ok) throw new Error(res.status);
          await cache.put(url, res);
        }
        progress(Math.round(++finished / list.length * 100));
      }
    }));
    navigator.storage?.persist?.().catch(() => {});
  }

  window.CedarBible = { BOOKS, NOTE, findBook, parse, format, label, name, toKey, fromKey, keyLabel, runs, step, load, ready, related, verses, plain, isSaved, save };
})();
