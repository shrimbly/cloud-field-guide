"""How the heights of the land are stored in ground/*.gz: each row less the one before it
and then each column too, with the sign in the last bit, low bytes first. `heights` in
ground.mjs reads them."""
import gzip
import numpy as np
def pack(h):
    d = np.diff(np.diff(h.astype(np.int64), axis=0, prepend=0), axis=1, prepend=0)
    v = ((d << 1) ^ (d >> 63))
    assert v.max() < 65536
    return gzip.compress(np.concatenate([(v & 255).ravel(), (v >> 8).ravel()]).astype(np.uint8).tobytes(), 9, mtime=0)
def unpack(b):
    b = np.frombuffer(gzip.decompress(b), np.uint8); half = b.size // 2; n = int(half ** .5)
    v = (b[:half] + (b[half:].astype(np.int64) << 8)).reshape(n, n)
    return np.cumsum(np.cumsum((v >> 1) ^ -(v & 1), axis=1), axis=0).astype(np.uint16)
