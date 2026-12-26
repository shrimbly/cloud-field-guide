# Makes the files in sound/ from freely licensed recordings. It needs ffmpeg and numpy.
#   python3 scripts/make-sound.py [folder to keep the downloads in]
# The music is only made quieter and smaller. Of each bird and of the plane it makes a loop
# without a seam. After a change put FILES in sound.mjs up by one, and give the length that is
# printed for a loop there as `long`. The credits are in the menu of the app, and have to stay.
import re, subprocess, sys, tempfile, urllib.request
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent.parent
KEEP = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
RATE, JOIN, EDGE = 44100, 3, .35      # samples a second, how long the ends of a loop overlap, and what is repeated past them, s
BUCKLEY = 'https://www.scottbuckley.com.au/library/wp-content/uploads/'
DOC = 'https://www.doc.govt.nz/globalassets/documents/conservation/native-animals/birds/bird-song/'

def fetch(url):
    KEEP.mkdir(parents=True, exist_ok=True)
    path = KEEP / url.split('/')[-1]
    if not path.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})) as r: path.write_bytes(r.read())
    return path
def ffmpeg(*args, data=None):
    return subprocess.run(['ffmpeg', '-hide_banner', '-y', *map(str, args)], input=data, capture_output=True, check=True)
def loudness(args, data=None):
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', ffmpeg(*args, '-af', 'ebur128', '-f', 'null', '-', data=data).stderr.decode())[-1])
def read(path, start, length, filters):
    out = ffmpeg('-ss', start, '-t', length, '-i', path, '-ac', 1, '-ar', RATE, '-af', filters, '-f', 'f32le', '-').stdout
    return np.frombuffer(out, np.float32).astype(np.float64)
RAW = ['-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', '-']
def write(name, args, target, bitrate, data=None):
    gain = target - loudness(args, data)
    ffmpeg(*args, '-map', '0:a', '-map_metadata', '-1', '-af', f'volume={gain:.2f}dB,alimiter=limit=.8:level=false', '-ar', RATE, '-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', HERE / 'sound' / f'{name}.m4a', data=data)

def music(name, url): write(name, ['-i', fetch(url)], -20, '96k')
def loop(name, x, target, bitrate='56k'):
    n = JOIN * RATE; k = np.linspace(0, np.pi / 2, n)
    body = x[:-n].copy()
    body[:n] = x[:n] * np.sin(k) + x[-n:] * np.cos(k)
    e = int(EDGE * RATE)
    write(name, RAW, target, bitrate, np.concatenate([body[-e:], body, body[:e]]).astype(np.float32).tobytes())
    print(name, 'long:', round(len(body) / RATE, 4))

(HERE / 'sound').mkdir(exist_ok=True)
music('day', BUCKLEY + '2020/05/sb_solace.mp3')
music('night', BUCKLEY + '2017/11/sb_cobalt.mp3')
# The rumble of wind and tape below the voice of the bird goes.
loop('tui', read(fetch(DOC + '46-tui-morning-chorus.mp3'), 8, 100, 'highpass=f=450,highpass=f=450'), -25)
loop('bellbird', read(fetch(DOC + '10-bellbird-morning-chorus.mp3'), 8, 71, 'highpass=f=700,highpass=f=700'), -25)
loop('morepork', read(fetch(DOC + 'morepork-song.mp3'), 4, 94, 'highpass=f=450,highpass=f=450'), -25)

# A jet that passes overhead, by unfa on freesound.org. The seconds around the pass are
# levelled and laid over each other in no order, so that it stays overhead.
jet = read(fetch('https://cdn.freesound.org/previews/168/168079_1038806-hq.mp3'), 30, 13, 'lowpass=f=2600')
w = RATE // 2; level = np.sqrt(np.convolve(jet ** 2, np.ones(w) / w, 'same')); jet = jet / np.maximum(level, 1e-4)
rng, long, grain = np.random.default_rng(7), 27 * RATE, 4 * RATE
bed, window = np.zeros(long + grain), np.sin(np.linspace(0, np.pi, grain))
for at in range(0, long, grain // 4):
    start = rng.integers(w, len(jet) - grain - w)
    bed[at:at + grain] += jet[start:start + grain] * window
loop('plane', bed[grain:long], -20)
