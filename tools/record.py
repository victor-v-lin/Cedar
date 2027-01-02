"""Records the reading voice with Kokoro (Apache 2.0): af_heart in English, zf_001 in Mandarin.

Run `python3 record.py en` and `python3 record.py zh` in a folder holding lines.json (node tools/lines.js > lines.json) and:
  github.com/thewh1teagle/kokoro-onnx releases: kokoro-v1.0.onnx, voices-v1.0.bin, kokoro-v1.1-zh.onnx, voices-v1.1-zh.bin
  github.com/k2-fsa/sherpa-onnx releases: the sense-voice model, which listens back to catch mistakes, and
  tokens.txt from kokoro-multi-lang-v1_1, rewritten as config-zh.json: {"vocab": {symbol: number}}
Python packages: kokoro-onnx, misaki[zh] 0.9.4, opencc-python-reimplemented, sherpa-onnx, scipy.
Recordings that match their words are kept. Then `python3 record.py pack <Cedar>` copies them in and writes js/voice.js."""
import difflib, glob, json, logging, os, re, shutil, subprocess, sys, warnings
import numpy as np
L = sys.argv[1]
lines = json.load(open('lines.json', encoding='utf-8'))

if L == 'pack':
    root, index = sys.argv[2], {}
    shutil.rmtree(f'{root}/audio', ignore_errors=True)
    for name, _, key, parts in lines:
        try: d = json.load(open(f'out/{name}.json'))
        except FileNotFoundError: continue
        if d['key'] != key: continue
        os.makedirs(os.path.dirname(f'{root}/audio/{name}'), exist_ok=True)
        shutil.copy(f'out/{name}.mp3', f'{root}/audio/{name}.mp3')
        index[name] = [key, d['length'], d['times']]
    open(f'{root}/js/voice.js', 'w').write('// Built by tools/record.py. Each recording in audio/: [name of its words, seconds, when each part starts].\nwindow.VOICE = {\n'
        + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, separators=(",", ":"))}' for k, v in index.items()) + '\n};\n')
    print(len(index), 'of', len(lines)); sys.exit()

warnings.filterwarnings('ignore'); logging.disable(logging.CRITICAL)
import onnxruntime as rt, sherpa_onnx
from kokoro_onnx import Kokoro
from scipy.signal import resample_poly
R = 24000
so = rt.SessionOptions(); so.intra_op_num_threads = 1
D = glob.glob('sherpa-onnx-sense-voice*')[0]
asr = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=D + '/model.int8.onnx', tokens=D + '/tokens.txt', num_threads=1, use_itn=False, language=L)

def hear(a):
    b, out, i = resample_poly(a, 2, 3).astype('float32'), '', 0
    while i < len(b):  # The checker is best on pieces under 25 seconds; cut at quiet spots.
        j = min(len(b), i + 20 * 16000)
        if j < len(b):
            w = [np.abs(b[q:q + 3200]).mean() for q in range(j - 96000, j, 1600)]
            j = j - 96000 + int(np.argmin(w)) * 1600 + 1600
        s = asr.create_stream(); s.accept_waveform(16000, b[i:j]); asr.decode_stream(s); out += ' ' + s.result.text; i = j
    return out

if L == 'en':
    k = Kokoro.from_session(rt.InferenceSession('kokoro-v1.0.onnx', so), 'voices-v1.0.bin')
    from kokoro_onnx.tokenizer import Tokenizer
    tk = Tokenizer()
    # Bible names the pronouncer gets wrong.
    NAMES = {'Balaam': 'bˈeɪləm', 'Esau': 'ˈiːsɔː', 'Boaz': 'bˈoʊæz', 'Job': 'dʒˈoʊb', 'Canaan': 'kˈeɪnən', 'Canaanite': 'kˈeɪnənˌaɪt', 'Capernaum': 'kəpˈɜːniəm', 'Belshazzar': 'bɛlʃˈæzɚ',
        'Nebuchadnezzar': 'nˌɛbəkədnˈɛzɚ', 'Emmaus': 'ɪmˈeɪəs', 'Ephraim': 'ˈiːfɹiəm', 'Israelite': 'ˈɪzɹiəlˌaɪt', 'Israelites': 'ˈɪzɹiəlˌaɪts', 'Levite': 'lˈiːvaɪt', 'Levites': 'lˈiːvaɪts', 'Moses': 'mˈoʊzᵻz',
        'Noah': 'nˈoʊə', 'Pilate': 'pˈaɪlət', 'Arimathea': 'ˌæɹɪməθˈiːə', 'Rahab': 'ɹˈeɪhæb', 'Silas': 'sˈaɪləs', 'Barabbas': 'bəɹˈæbəs', 'Caiaphas': 'kˈeɪəfəs', 'Annas': 'ˈænəs', 'Clopas': 'klˈoʊpəs',
        'Cephas': 'sˈiːfəs', 'Bethsaida': 'bɛθsˈeɪᵻdə', 'Nathanael': 'nəθˈænjəl', 'Naaman': 'nˈeɪəmən', 'Haman': 'hˈeɪmən', 'Ananias': 'ˌænənˈaɪəs', 'Judea': 'dʒuːdˈiːə', 'Judean': 'dʒuːdˈiːən',
        'Malchus': 'mˈælkəs', 'Magdalene': 'mˈæɡdəlˌiːn', 'Messiah': 'məsˈaɪə', 'Solomon': 'sˈɑːləmən', 'Siloam': 'saɪlˈoʊəm', 'Sychar': 'sˈaɪkɑːɹ', 'Golgotha': 'ɡˈɑːlɡəθə', 'Gomorrah': 'ɡəmˈɔːɹə',
        'Sodom': 'sˈɑːdəm', 'Triumphal': 'tɹaɪˈʌmfəl', 'Salim': 'sˈeɪlɪm', 'Eli': 'ˈiːlaɪ', 'Zacchaeus': 'zækˈiːəs', 'Darius': 'dəɹˈaɪəs', 'Amid': 'əmˈɪd', 'used it': 'jˈuːzd ɪt'}
    plain = lambda p: re.sub('[ˈˌ]', '', p).strip()
    HEARD = {n: re.compile(r'(?<![a-zɐ-ʒˈˌː])' + ''.join('[ˈˌ]?' + re.escape(c) for c in plain(tk.phonemize(n, 'en-us')))) for n in NAMES}
    def say(t): return re.sub(r'\bLORD\b', 'Lord', re.sub(r'\bGOD\b', 'God', t)).replace(' & ', ' and ')
    def sounds(t):
        p = tk.phonemize(say(t), 'en-us')
        for n in sorted(NAMES, key=len, reverse=True):
            if not re.search(rf'\b{n}\b', t): continue
            p, found = HEARD[n].subn(NAMES[n], p)
            if not found: print('name not matched:', n, '|', t, '|', p, flush=True)
        return p
    voice, pace = 'af_heart', (.97, .92, 1.02)
    norm = lambda t: re.sub(r'[^a-z ]', '', re.sub(r'[—–-]', ' ', t.lower()).replace('&', 'and')).split()
else:
    from misaki import zh; from opencc import OpenCC; from pypinyin import lazy_pinyin
    k = Kokoro.from_session(rt.InferenceSession('kokoro-v1.1-zh.onnx', so), 'voices-v1.1-zh.bin', vocab_config='config-zh.json')
    cc = OpenCC('t2s'); g = zh.ZHG2P(version='1.1')
    def say(t):
        t = cc.convert(t)
        t = re.sub('(?<!显)著(?!名|作)|(?<=按)著', '着', t)
        # 地 is only "de" after a describing word; anywhere else it means earth and is read "di".
        t = re.sub(r'地(?![方面位震土上])', lambda m: '地' if HOW.search(t[:m.start()]) else '帝', t)
        for a, b in {'祂': '他', '祢': '你', '牠': '它', '甚么': '什么', '妳': '你', '「': '', '」': '', '『': '', '』': '', '……': '，', '：': '，', '（': '，', '）': '，', ' ': ''}.items(): t = t.replace(a, b)
        return re.sub('，([。！？；，])', r'\1', re.sub('，+', '，', re.sub('([。！？；])，', r'\1', t)))
    HOW = re.compile('(实实在在|忠心|平安|快乐|留恋|大大|静静|安静|准确|伤心|诚实|悲伤|欢喜|温柔|忽然|满满|永远|不停|明明|暗暗|欢欢喜喜|快快|全全|无故|不住|一一)$')
    def sounds(t):
        t = say(t); p = g(t)[0]
        # 着 is "zhe" after most verbs and "zhao" when something is found or received.
        at = [m.start() for m in re.finditer('着', t)]
        if p.count('ㄓㄜ5') == len(at):
            it = iter(at)
            p = re.sub('ㄓㄜ5', lambda m: 'ㄓㄠ2' if re.search('(得|找|寻|用不|不)$', t[:next(it)]) else m[0], p)
        elif at: print('着 count:', t, p, flush=True)
        return p
    voice, pace = 'zf_001', (.95, .9, 1.0)
    norm = lambda t: lazy_pinyin(re.sub(r'[^\u4e00-\u9fff]', '', cc.convert(say(t))))

if len(sys.argv) > 2:  # Show how every line would be pronounced, without recording.
    for name, lang, _, parts in lines:
        if lang == L: print(name, [sounds(p) for p in parts if p])
    sys.exit()

def speak(text, log):
    best = None
    for sp in pace:
        a, _ = k.create(sounds(text), voice=voice, speed=sp, is_phonemes=True)
        h = hear(a)
        score = difflib.SequenceMatcher(None, norm(text), norm(h), autojunk=False).ratio()
        if best is None or score > best[0]: best = (score, a, h)
        if score >= .93: break
    score, a, h = best
    log.append([round(score, 3), text, h])
    loud = np.where(np.abs(a) > .01)[0]
    return a[max(0, loud[0] - 1000):loud[-1] + 2000].astype('float32')

def cut(a, texts):
    """Where each verse starts in a passage read in one breath: by length, moved to the nearest pause."""
    size = [max(1, len(t)) for t in texts]; at = [0]
    for i in range(1, len(texts)):
        guess = int(len(a) * sum(size[:i]) / sum(size)); lo = max(at[-1] + R // 2, guess - int(.9 * R)); hi = min(len(a) - 2400, guess + int(.9 * R))
        spots = range(lo, hi, 480)
        at.append(min(spots, key=lambda q: np.abs(a[q:q + 2400]).mean() + .004 * abs(q - guess) / R) + 1200 if len(spots) else guess)
    return at

for name, lang, key, parts in lines:
    f = f'out/{name}'
    if lang != L: continue
    if os.path.exists(f + '.json') and json.load(open(f + '.json'))['key'] == key: continue
    os.makedirs(os.path.dirname(f), exist_ok=True)
    chapter = '.' in name; log, times, sound, n = [], [], [], 0
    groups = []  # Verses that share a sentence are read together so the voice doesn't stop halfway.
    for i, p in enumerate(parts):
        if chapter and i > 1 and groups[-1] and p and parts[i - 1] and not re.search(r'[.!?。！？][”’」』]*$', parts[i - 1]) and sum(len(parts[q]) for q in groups[-1]) < (420 if L == 'en' else 130): groups[-1].append(i)
        else: groups.append([i])
    for q in groups:
        texts = [parts[i] for i in q]
        if not any(texts): times.append(round(n / R, 2)); continue
        a = speak((' ' if L == 'en' else '').join(texts), log)
        times += [round((n + x) / R, 2) for x in cut(a, texts)]
        gap = np.zeros(int(R * (.75 if q[0] == 0 else .4 if chapter else .7)), 'float32')
        sound += [a, gap]; n += len(a) + len(gap)
    a = np.concatenate(sound)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-af', 'loudnorm=I=-18:TP=-2:LRA=9', '-ar', str(R), '-c:a', 'libmp3lame', '-b:a', '40k', f + '.mp3'], input=a.tobytes(), check=True)
    json.dump({'key': key, 'length': round(n / R, 1), 'times': times}, open(f + '.json', 'w'))
    open(f'log_{L}.jsonl', 'a').write(json.dumps([name, log], ensure_ascii=False) + '\n')
