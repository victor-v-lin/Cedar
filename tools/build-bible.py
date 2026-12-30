"""Builds data/ from github.com/scrollmapper/bible_databases.

Usage: python3 tools/build-bible.py <path to that repo> <path to Cedar>

Each book file is a list of chapters, each a list of verses. A verse is:
  "text"          normal
  "title\\ntext"   a psalm with its heading
  ""              left out of this translation
  null            printed as part of the verse before it
"""
import collections, glob, json, os, re, sqlite3, sys

src, out = sys.argv[1], sys.argv[2]
dump = lambda path, data: (os.makedirs(os.path.dirname(path), exist_ok=True),
                           open(path, 'w', encoding='utf-8').write(json.dumps(data, ensure_ascii=False, separators=(',', ':'))))
load = lambda name: json.load(open(f'{src}/formats/json/{name}.json', encoding='utf-8'))['books']

# English psalm headings are run into verse 1. These openings mark a heading sentence.
HEAD = re.compile(r"(For the choirmaster|A Psalm|Psalm of|Of David|Of Solomon|Of Asaph|Of the sons|A Maskil|A Miktam|A Shiggaion|A [Pp]rayer( of| by|\.)|A [Ss]ong|A praise|A love song|A Prayer|According to|With stringed|To the tune|To bring rem|For Jeduthun|For instruction|When (he|Nathan|the Ziph|Saul|the Phil)|After Doeg)")

HEAD_KJV = re.compile(r"(To the chief|A Psalm|A Song|A Prayer|David.s|Michtam|Maschil|Shiggaion|Altaschith|An Prayer|A Michtam)")

# Slips in the source file, checked against a second edition.
FIX_ZH = {(26, 3, 24): ('說：「我捆', '說：「我們捆'), (29, 6, 2): ('看那些比', '看那些國比'),
          (38, 2, 3): ('糞抹你們', '糞抹在你們'), (42, 4, 24): ('或無個字', '或無「個」字'), (39, 4, 21): ('二人，西庇太', '二人，就是西庇太')}


def split_heading(text, head):
    parts = re.split(r'(?<=[.?:”])\s+(?=[“A-Z])', text)
    n = 0
    while n < len(parts) - 1 and (head.match(parts[n]) or (n and parts[n] == 'He said:')):
        n += 1
    # A quotation inside a heading can be split in two; keep it whole.
    return ' '.join(parts[:n]) + '\n' + ' '.join(parts[n:]) if n else text


def clean_zh(b, c, v, text):
    text = re.sub(r'\s', '', text).replace('─', '－').replace('•', '‧').replace('﹞', '').replace('....', '…').replace('...', '…')
    if (b, c, v) in FIX_ZH:
        old, new = FIX_ZH[b, c, v]
        assert old in text, (b, c, v, text)
        text = text.replace(old, new)
    if text in ('a', '併入上節'):
        return None
    if b == 18 and v == 1 and text.startswith('（'):
        depth = 0
        for i, ch in enumerate(text):
            depth += (ch == '（') - (ch == '）')
            if not depth:
                return text[1:i] + '\n' + text[i + 1:]
    return text


counts = []
for folder, name in (('bsb', 'BSB'), ('kjv', 'KJV'), ('cuv', 'ChiUn')):
    for b, book in enumerate(load(name)):
        chapters = []
        for ch in book['chapters']:
            c = ch['chapter']
            verses = []
            for v in ch['verses']:
                t = v['text'].strip()
                if folder == 'cuv':
                    t = clean_zh(b, c, v['verse'], t)
                elif b == 18 and v['verse'] == 1:
                    t = split_heading(t, HEAD if folder == 'bsb' else HEAD_KJV)
                verses.append(t)
            chapters.append(verses)
        if folder == 'cuv' and b == 42:  # John 7:53 sits at the start of 8:1 in the source.
            first, rest = chapters[7][0].split('；', 1)
            chapters[6][52], chapters[7][0] = first + '；', rest
        if folder == 'bsb':
            counts.append([len(c) for c in chapters])
        dump(f'{out}/data/{folder}/{b + 1}.json', chapters)
print('Verse counts per chapter, for BOOKS in js/bible.js:', json.dumps(counts))

names = [b['name'] for b in load('KJV')]
alias = {n.replace('III ', '3 ').replace('II ', '2 ').replace('I ', '1 ').replace(' of John', ''): i for i, n in enumerate(names)}
alias['Song of Solomon'] = names.index('Song of Solomon')
best = collections.defaultdict(dict)
for f in glob.glob(f'{src}/formats/sqlite/extras/*.db'):
    for _, fb, fc, fv, tb, tc, a, z, votes in sqlite3.connect(f).execute('select * from cross_references'):
        if votes > 0:
            key = (alias[tb] + 1, tc, a, z if z and z > a else a)
            best[alias[fb], fc, fv][key] = max(votes, best[alias[fb], fc, fv].get(key, 0))
for b in range(66):
    book = {}
    for (fb, c, v), refs in best.items():
        if fb == b:
            top = []
            for r, _ in sorted(refs.items(), key=lambda x: (-x[1], x[0])):
                if len(top) == 10:
                    break
                # Skip a reference that overlaps a better-voted one, or that leaves the chapter.
                if r[2] <= counts[r[0] - 1][r[1] - 1] and not any(t[:2] == r[:2] and t[2] <= r[3] and r[2] <= t[3] for t in top):
                    top.append(r)
            book[f'{c}.{v}'] = ['.'.join(map(str, r[:3])) + (f'-{r[3]}' if r[3] > r[2] else '') for r in top]
    dump(f'{out}/data/xref/{b + 1}.json', book)
