// Lists what has a recording: [name, language, key, parts]. Stories first, then the Bible books in BOOKS.
// Usage: node tools/lines.js > lines.json, then tools/record.py
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const BOOKS = [43]; // John, where the app starts new readers. Add a book's number here to record it too.
global.window = global;
for (const f of ['bible', 'verses', 'stories', 'stories-zh', 'speech']) require(path.join(root, 'js', f + '.js'));
const S = window.CedarSpeech, out = [];
const add = (name, lang, parts) => out.push([name, lang, S.key(parts), parts]);
for (const s of window.STORIES) for (const lang of ['en', 'zh']) add(`${lang}/${s.id}`, lang, S.story(s, lang === 'zh'));
for (const b of BOOKS) for (const [v, lang] of [['bsb', 'en'], ['cuv', 'zh']])
  JSON.parse(fs.readFileSync(path.join(root, 'data', v, b + '.json'))).forEach((ch, i) => add(`${v}/${b}.${i + 1}`, lang, S.chapter(b, i + 1, ch, lang === 'zh')));
console.log(JSON.stringify(out));
