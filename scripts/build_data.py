"""Builds public/ecg.bin and public/land.bin. Only needed if you change the source data.

Usage: python3 scripts/build_data.py 00004_hr.dat ne_110m_land.geojson
  ECG:  https://physionet.org/files/ptb-xl/1.0.3/records500/00000/00004_hr.dat (CC BY 4.0)
  Land: Natural Earth 1:110m land, GeoJSON (public domain)
Needs numpy, scipy and pillow.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.signal import butter, find_peaks, sosfiltfilt

ecg_path, land_path = sys.argv[1:]

# ECG: 10 s at 500 Hz, 12 leads, 1000 units per mV.
ecg = np.fromfile(ecg_path, "<i2").reshape(5000, 12) / 1000
ecg = sosfiltfilt(butter(3, [0.5, 40], "band", fs=500, output="sos"), ecg, axis=0)

# Dower's matrix writes leads I, II, V1..V6 as projections of one 3D heart vector
# (x left, y down, z back). Its pseudo-inverse recovers that vector from the leads.
dower = np.array([
    [0.632, -0.235, 0.059], [0.235, 1.066, -0.132], [-0.515, 0.157, -0.917], [0.044, 0.164, -1.387],
    [0.882, 0.098, -1.277], [1.213, 0.127, -0.601], [1.125, 0.127, -0.086], [0.831, 0.076, 0.230],
])
heart = ecg[:, [0, 1, 6, 7, 8, 9, 10, 11]] @ np.linalg.pinv(dower).T
size = np.linalg.norm(heart, axis=1)
peaks = find_peaks(size, height=0.6 * size.max(), distance=200)[0]
print("R_PEAKS (s):", [round(float(p) / 500, 2) for p in peaks])

# 2500 rows of 15 int16 values: 12 leads, then the heart vector, all in microvolts.
rows = np.hstack([ecg, heart])[::2]
(rows * 1000).round().astype("<i2").tofile("public/ecg.bin")

# Land: evenly spread points on the sphere, kept where they fall on land. lon, lat in centidegrees.
mask = Image.new("1", (3600, 1800))
draw = ImageDraw.Draw(mask)
for feature in json.load(open(land_path))["features"]:
    geometry = feature["geometry"]
    polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    for rings in polygons:
        for i, ring in enumerate(rings):
            draw.polygon([((lon + 180) * 10, (90 - lat) * 10) for lon, lat, *_ in ring], fill=int(i == 0))
n = 90_000
k = np.arange(n) + 0.5
lat = np.degrees(np.arcsin(1 - 2 * k / n))
lon = (k * 137.50776405) % 360 - 180
land = np.array(mask)[((90 - lat) * 10).astype(int).clip(0, 1799), ((lon + 180) * 10).astype(int).clip(0, 3599)]
points = np.stack([lon, lat], 1)[land]
np.random.default_rng(1).shuffle(points)
(points * 100).round().astype("<i2").tofile("public/land.bin")
print("land points:", len(points))
