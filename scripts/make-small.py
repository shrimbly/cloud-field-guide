# The ground at half size, for phones and tablets (see ground.mjs). Run it after make-land.py.
import cv2, pathlib
G = pathlib.Path(__file__).parent.parent / 'ground'
for f in ('near.jpg', 'far.jpg', 'near-cover.webp', 'far-cover.webp'):
    a = cv2.imread(str(G / f), cv2.IMREAD_UNCHANGED)
    a = cv2.resize(a, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    stem, kind = f.split('.')
    cv2.imwrite(str(G / f'{stem}-small.{kind}'), a, [cv2.IMWRITE_JPEG_QUALITY, 88] if kind == 'jpg' else [cv2.IMWRITE_WEBP_QUALITY, 101])   # above 100 nothing is lost
