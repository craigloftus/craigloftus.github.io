"""Terrain assets for the home page, cut from the Faceby LIDAR.

Source: Environment Agency LIDAR Composite DTM at 2 m (2022 composite),
Open Government Licence v3.0, as fetched by ~/dev/faceby (pipeline/wcs.py).
The raw GeoTIFF is ~34 MB and lives outside this repo; only the small
derived assets written by this script are meant to be published.

Run with the Faceby project's virtualenv, which has numpy, scipy, rasterio,
matplotlib and Pillow:

    ~/dev/faceby/.venv/bin/python scripts/terrain/terrain.py <command> [options]

Commands (all take --bbox E_MIN N_MIN E_MAX N_MAX in OSGB metres, default
the "hero" crop below, and --out PATH):

    relief     shaded relief PNG, greyscale or tinted
    elevation  normalised elevation PNG (0 = lowest in crop, 255 = highest)
    contours   SVG of contour lines; index contours get class="index"
    profiles   JSON of west-to-east elevation profiles, one per row (ridgelines)
    section    JSON of an elevation section along a polyline of OSGB points
    heightmap  RG-packed PNG + JSON for WebGL (elev = base + (R*256+G)/65535*span)
    landmarks  JSON of named places with their position in the crop (0..1)

Coordinates: x grows east, y grows south (image convention), so a landmark's
`fx`, `fy` can be used directly as a percentage position over an image or
SVG made from the same bbox.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

SOURCE = Path.home() / "dev/faceby/data/raw/mid_dtm_2m.tif"
SOURCE_RES = 2.0
ATTRIBUTION = (
    "Contains Environment Agency information © Environment Agency and/or "
    "database right. LIDAR Composite DTM 2022, Open Government Licence v3.0."
)

# The whole 2 m tile is E 445504..453696, N 499054..507246 (8.192 km square,
# centred on Faceby). The default crop is the full width and a 2:1 band that
# keeps the flat vale along the top (quiet ground for text) and the Cleveland
# scarp, Carlton Bank and the moor edge along the bottom.
CROPS = {
    "hero": (445504.0, 500600.0, 453696.0, 504696.0),   # 8192 x 4096 m, 2:1
    "band": (445504.0, 501300.0, 453696.0, 504030.0),   # 8192 x 2730 m, 3:1
    "square": (445504.0, 499054.0, 453696.0, 507246.0),  # the whole tile
    "village": (448576.0, 502102.0, 450624.0, 504150.0), # 2 km square on Faceby
}

# Checked against the DTM (summit found as the local maximum; village points
# from the OSM place nodes / published grid references).
LANDMARKS = [
    {"name": "Faceby", "kind": "village", "E": 449600, "N": 503150},
    {"name": "Carlton Bank", "kind": "summit", "E": 451933, "N": 502587},
    {"name": "Whorlton", "kind": "village", "E": 448243, "N": 502203},
    {"name": "Swainby", "kind": "village", "E": 447700, "N": 502000},
    {"name": "Carlton in Cleveland", "kind": "village", "E": 450700, "N": 504400},
    {"name": "Live Moor", "kind": "moor", "E": 451399, "N": 501609},
]


# ---------------------------------------------------------------- loading

def load(bbox, res=SOURCE_RES):
    """Elevation grid (rows north->south) for bbox, resampled to res metres."""
    import rasterio
    from rasterio.windows import from_bounds

    e0, n0, e1, n1 = bbox
    with rasterio.open(SOURCE) as src:
        win = from_bounds(e0, n0, e1, n1, src.transform)
        z = src.read(1, window=win, boundless=True, fill_value=np.nan).astype(np.float64)
    if np.isnan(z).any():
        from scipy import ndimage
        idx = ndimage.distance_transform_edt(np.isnan(z), return_distances=False, return_indices=True)
        z = z[tuple(idx)]
    if res != SOURCE_RES:
        z = resample(z, res / SOURCE_RES)
    return z


def resample(z, factor):
    """Downsample by an area average (factor > 1) or upsample bilinearly."""
    from scipy import ndimage
    if factor > 1 and float(factor).is_integer():
        f = int(factor)
        h, w = (z.shape[0] // f) * f, (z.shape[1] // f) * f
        return z[:h, :w].reshape(h // f, f, w // f, f).mean(axis=(1, 3))
    return ndimage.zoom(z, 1 / factor, order=1)


def to_width(z, width):
    """Resample so the grid is `width` columns wide, keeping aspect."""
    from scipy import ndimage
    s = width / z.shape[1]
    if s < 1:
        z = ndimage.gaussian_filter(z, sigma=0.5 / s)
    return ndimage.zoom(z, s, order=1)


# ---------------------------------------------------------------- shading

def hillshade(z, res, azimuth=315.0, altitude=40.0, exaggeration=1.0):
    gy, gx = np.gradient(z * exaggeration, res)
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    az, alt = math.radians(azimuth), math.radians(altitude)
    return np.clip(np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect), 0, 1)


def multi_hillshade(z, res, exaggeration=1.5):
    """Weighted multi-directional shade: softer and more legible than one sun."""
    shades = [(315, 0.5), (270, 0.2), (0, 0.2), (225, 0.1)]
    return sum(w * hillshade(z, res, a, 40, exaggeration) for a, w in shades)


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64) / 255


def save_png(rgb_or_grey, out, quality=None):
    from PIL import Image
    a = np.clip(rgb_or_grey * 255 + 0.5, 0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    if out.suffix.lower() in (".jpg", ".jpeg"):
        im.convert("RGB").save(out, quality=quality or 82, optimize=True, progressive=True)
    elif out.suffix.lower() == ".webp":
        im.save(out, quality=quality or 80, method=6)
    else:
        im.save(out, optimize=True)
    return out


# ---------------------------------------------------------------- commands

def cmd_relief(a):
    z = load(a.bbox)
    res = (a.bbox[2] - a.bbox[0]) / a.width
    z = to_width(z, a.width)
    h = multi_hillshade(z, res, a.exaggeration) if a.multi else hillshade(z, res, a.azimuth, a.altitude, a.exaggeration)
    # Flatten so level ground sits at a mid tone that can be tinted.
    flat = math.sin(math.radians(40 if a.multi else a.altitude))
    h = np.clip(0.5 + (h - flat) * a.contrast, 0, 1)
    if a.light and a.shadow:
        lo, hi = hexrgb(a.shadow), hexrgb(a.light)
        mid = hexrgb(a.mid) if a.mid else (lo + hi) / 2
        t = h[..., None]
        img = np.where(t < 0.5, lo + (mid - lo) * (t / 0.5), mid + (hi - mid) * ((t - 0.5) / 0.5))
    else:
        img = h
    print(save_png(img, a.out, a.quality))


def cmd_elevation(a):
    z = to_width(load(a.bbox), a.width)
    t = (z - z.min()) / (z.max() - z.min())
    print(save_png(t, a.out))
    print(json.dumps({"min": round(float(z.min()), 1), "max": round(float(z.max()), 1)}))


def cmd_contours(a):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from scipy import ndimage

    z = load(a.bbox, res=a.res)
    z = ndimage.gaussian_filter(z, a.smooth) if a.smooth else z
    h, w = z.shape
    lo = math.ceil(z.min() / a.interval) * a.interval
    levels = np.arange(lo, z.max(), a.interval)
    cs = plt.contour(np.arange(w), np.arange(h), z, levels=levels)
    vw = a.width
    s = vw / w
    vh = round(h * s, 1)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw} {vh}" preserveAspectRatio="xMidYMid slice">']
    n_pts = 0
    for level, segs in zip(cs.levels, cs.allsegs):
        paths = []
        for seg in segs:
            if len(seg) < a.min_points:
                continue
            seg = simplify(seg * s, a.tolerance)
            n_pts += len(seg)
            d = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in seg)
            paths.append(d)
        if not paths:
            continue
        cls = "index" if round(level) % a.index == 0 else "minor"
        out.append(f'<path class="{cls}" data-elev="{int(round(level))}" d="{"".join(paths)}"/>')
    out.append("</svg>")
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text("\n".join(out))
    print(a.out, f"{len(levels)} levels, {n_pts} points, {Path(a.out).stat().st_size // 1024} KB")


def simplify(pts, tol):
    """Ramer-Douglas-Peucker, iterative."""
    if tol <= 0 or len(pts) < 3:
        return pts
    keep = np.zeros(len(pts), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        p, q = pts[i], pts[j]
        seg = pts[i + 1:j]
        d = q - p
        n = math.hypot(*d)
        v = seg - p
        dist = np.abs(d[0] * v[:, 1] - d[1] * v[:, 0]) / n if n else np.hypot(v[:, 0], v[:, 1])
        k = int(np.argmax(dist))
        if dist[k] > tol:
            m = i + 1 + k
            keep[m] = True
            stack += [(i, m), (m, j)]
    return pts[keep]


def cmd_profiles(a):
    z = load(a.bbox)
    rows = np.linspace(0, z.shape[0] - 1, a.rows).round().astype(int)
    cols = np.linspace(0, z.shape[1] - 1, a.samples).round().astype(int)
    from scipy import ndimage
    zs = ndimage.gaussian_filter(z, 2)
    data = {
        "bbox": a.bbox, "rows": a.rows, "samples": a.samples,
        "min": round(float(z.min()), 1), "max": round(float(z.max()), 1),
        "north_to_south": [[round(float(v), 1) for v in zs[r, cols]] for r in rows],
        "attribution": ATTRIBUTION,
    }
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(data, separators=(",", ":")))
    print(a.out, Path(a.out).stat().st_size // 1024, "KB")


def cmd_section(a):
    import rasterio
    from scipy import ndimage
    pts = [tuple(map(float, p.split(","))) for p in a.points]
    with rasterio.open(SOURCE) as src:
        z = src.read(1).astype(np.float64)
        inv = ~src.transform
    out, dist = [], 0.0
    for (e0, n0), (e1, n1) in zip(pts, pts[1:]):
        L = math.hypot(e1 - e0, n1 - n0)
        n = max(2, int(L / a.step))
        for i in range(n):
            t = i / n
            e, nn = e0 + (e1 - e0) * t, n0 + (n1 - n0) * t
            c, r = inv * (e, nn)
            v = ndimage.map_coordinates(z, [[r - 0.5], [c - 0.5]], order=1)[0]
            out.append([round(dist + L * t, 1), round(float(v), 1)])
        dist += L
    data = {"points": pts, "step": a.step, "distance_elevation": out, "attribution": ATTRIBUTION}
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(data, separators=(",", ":")))
    print(a.out, len(out), "samples, length", round(dist), "m")


def cmd_heightmap(a):
    z = to_width(load(a.bbox), a.width)
    base, span = math.floor(z.min()) - 1, math.ceil(z.max() - z.min()) + 2
    q = np.round((z - base) / span * 65535).astype(np.uint32)
    if a.bits < 16:
        # Round onto a coarser grid of the same 16-bit decode (not a mask, which
        # floors): the low byte compresses far better, the decode is unchanged.
        step = 1 << (16 - a.bits)
        q = np.minimum(np.round(q / step) * step, 65535).astype(np.uint32)
    rgb = np.zeros(z.shape + (3,), np.uint8)
    rgb[..., 0], rgb[..., 1] = q >> 8, q & 255
    from PIL import Image
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    if str(a.out).lower().endswith(".webp"):
        Image.fromarray(rgb).save(a.out, lossless=True, quality=100, method=6)  # exact, ~30% smaller
    else:
        Image.fromarray(rgb).save(a.out, optimize=True)
    meta = {
        "url": Path(a.out).name, "width": z.shape[1], "height": z.shape[0],
        "bbox": a.bbox, "metres_per_px": (a.bbox[2] - a.bbox[0]) / z.shape[1],
        "decode": "elevation = base + ((R * 256 + G) / 65535) * span",
        "base": base, "span": span, "bits": a.bits, "step_m": round(span / 2 ** a.bits, 3), "min": round(float(z.min()), 1), "max": round(float(z.max()), 1),
        "landmarks": landmarks(a.bbox), "attribution": ATTRIBUTION,
    }
    Path(a.out).with_suffix(".json").write_text(json.dumps(meta, indent=1))
    print(a.out, Path(a.out).stat().st_size // 1024, "KB", z.shape)


def landmarks(bbox):
    e0, n0, e1, n1 = bbox
    import rasterio
    with rasterio.open(SOURCE) as src:
        z = src.read(1)
        inv = ~src.transform
        res = []
        for lm in LANDMARKS:
            c, r = inv * (lm["E"], lm["N"])
            res.append({**lm, "elev": round(float(z[int(r), int(c)])),
                        "fx": round((lm["E"] - e0) / (e1 - e0), 4),
                        "fy": round((n1 - lm["N"]) / (n1 - n0), 4),
                        "inside": e0 <= lm["E"] <= e1 and n0 <= lm["N"] <= n1})
    return res


def cmd_landmarks(a):
    s = json.dumps({"bbox": a.bbox, "landmarks": landmarks(a.bbox), "attribution": ATTRIBUTION}, indent=1)
    if a.out:
        Path(a.out).parent.mkdir(parents=True, exist_ok=True)
        Path(a.out).write_text(s)
    print(s)


# ---------------------------------------------------------------- cli

def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp, out=True):
        sp.add_argument("--crop", choices=CROPS, default="hero", help="named bbox (default hero)")
        sp.add_argument("--bbox", type=float, nargs=4, metavar=("E0", "N0", "E1", "N1"))
        sp.add_argument("--out", required=out)

    sp = sub.add_parser("relief"); common(sp)
    sp.add_argument("--width", type=int, default=2400)
    sp.add_argument("--multi", action="store_true", help="multi-directional shade")
    sp.add_argument("--azimuth", type=float, default=315)
    sp.add_argument("--altitude", type=float, default=35)
    sp.add_argument("--exaggeration", type=float, default=1.5)
    sp.add_argument("--contrast", type=float, default=1.0)
    sp.add_argument("--light", help="hex for lit slopes (with --shadow, makes a tinted ramp)")
    sp.add_argument("--mid", help="hex for level ground")
    sp.add_argument("--shadow", help="hex for shaded slopes")
    sp.add_argument("--quality", type=int)
    sp.set_defaults(fn=cmd_relief)

    sp = sub.add_parser("elevation"); common(sp)
    sp.add_argument("--width", type=int, default=1200)
    sp.set_defaults(fn=cmd_elevation)

    sp = sub.add_parser("contours"); common(sp)
    sp.add_argument("--interval", type=float, default=10)
    sp.add_argument("--index", type=int, default=50, help="every Nth metre is an index contour")
    sp.add_argument("--res", type=float, default=8, help="grid metres before tracing")
    sp.add_argument("--smooth", type=float, default=1.0, help="gaussian sigma in grid cells")
    sp.add_argument("--width", type=float, default=1600, help="SVG viewBox width")
    sp.add_argument("--tolerance", type=float, default=0.6, help="simplification, viewBox units")
    sp.add_argument("--min-points", type=int, default=8, dest="min_points")
    sp.set_defaults(fn=cmd_contours)

    sp = sub.add_parser("profiles"); common(sp)
    sp.add_argument("--rows", type=int, default=60)
    sp.add_argument("--samples", type=int, default=400)
    sp.set_defaults(fn=cmd_profiles)

    sp = sub.add_parser("section"); common(sp)
    sp.add_argument("--points", nargs="+", required=True, help="E,N pairs in OSGB metres")
    sp.add_argument("--step", type=float, default=10)
    sp.set_defaults(fn=cmd_section)

    sp = sub.add_parser("heightmap"); common(sp)
    sp.add_argument("--width", type=int, default=1024)
    sp.add_argument("--bits", type=int, default=16, help="effective quantisation bits (12 is ~0.1 m here)")
    sp.set_defaults(fn=cmd_heightmap)

    sp = sub.add_parser("landmarks"); common(sp, out=False)
    sp.set_defaults(fn=cmd_landmarks)

    a = p.parse_args(argv)
    a.bbox = tuple(a.bbox) if a.bbox else CROPS[a.crop]
    a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
