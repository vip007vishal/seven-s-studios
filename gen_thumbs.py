"""
Build web-ready assets for SEVEN'S STUDIOS.

Run after adding images to a portfolio folder and listing them in its manifest.json:

    python gen_thumbs.py            # portfolio images + brand assets
    python gen_thumbs.py --video    # also re-encode main.mp4 (needs imageio-ffmpeg or ffmpeg)

Originals are never modified. Output:
    assets/img/work/<same path as source>/<name>-{480,960,2400}.webp
    assets/data/images.json     dimensions + available sizes for every manifest entry
    assets/img/brand/*          wordmark and emblem derived from SEVEN.png / icon.png
    assets/media/*              H.264 studio video + poster

Requires Pillow. The emblem trace also uses numpy.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None  # our own design files, not untrusted input

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "assets" / "img" / "work"
DATA = ROOT / "assets" / "data"
BRAND = ROOT / "assets" / "img" / "brand"
MEDIA = ROOT / "assets" / "media"

MANIFEST_DIRS = [
    "portfolio/graphic-design/logos",
    "portfolio/graphic-design/mockups",
    "portfolio/graphic-design/posters",
    "portfolio/3d-animation",
    "portfolio/app-development",
    "portfolio/web-development",
    "portfolio/video-editing",
    "portfolio/vfx-graphics",
]

SIZES = (480, 960, 2400)  # longest side
QUALITY = {480: 78, 960: 80, 2400: 88}
IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def read_manifest(folder):
    path = ROOT / folder / "manifest.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8") or "[]")


def portfolio_images():
    meta = {}
    for folder in MANIFEST_DIRS:
        for name in read_manifest(folder):
            rel = name if name.startswith("portfolio/") else f"{folder}/{name}"
            src = ROOT / rel
            if src.suffix.lower() not in IMG_EXTS or not src.exists():
                print(f"  skip (missing or not an image): {rel}")
                continue

            stem = Path(rel).with_suffix("")
            with Image.open(src) as probe:
                w, h = probe.size
            longest = max(w, h)
            # Only generate sizes that do not upscale; always keep at least one.
            sizes = [s for s in SIZES if s <= longest] or [longest]
            if longest < SIZES[-1] and longest not in sizes:
                sizes.append(longest)

            targets = {s: OUT / f"{stem}-{s}.webp" for s in sizes}
            stale = [s for s, t in targets.items()
                     if not t.exists() or t.stat().st_mtime < src.stat().st_mtime]
            if stale:
                with Image.open(src) as im:
                    has_alpha = im.mode in ("RGBA", "LA", "P")
                    im = im.convert("RGBA" if has_alpha else "RGB")
                    for s in sorted(stale, reverse=True):
                        copy = im.copy()
                        copy.thumbnail((s, s), Image.LANCZOS)
                        targets[s].parent.mkdir(parents=True, exist_ok=True)
                        copy.save(targets[s], "WEBP", quality=QUALITY.get(s, 86), method=4)
                print(f"  {rel}: {', '.join(str(s) for s in stale)}")

            meta[rel] = {"w": w, "h": h, "s": sorted(sizes), "mb": round(src.stat().st_size / 1048576, 1)}

    DATA.mkdir(parents=True, exist_ok=True)
    (DATA / "images.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    print(f"portfolio: {len(meta)} images indexed")


def trace_emblem():
    """Extract and smooth the central 'S' contour from icon.png."""
    import numpy as np

    size = 1600
    alpha = Image.open(ROOT / "icon.png").convert("RGBA").getchannel("A").resize((size, size), Image.LANCZOS)
    mask = np.array(alpha) > 127

    # Flood fill from the first opaque pixel on the horizontal centre line near the middle.
    cy = cx = size // 2
    seeds = np.argwhere(mask[cy - 40:cy + 40, cx - 40:cx + 40])
    seed = tuple(seeds[0] + (cy - 40, cx - 40))
    comp = np.zeros_like(mask)
    stack = [seed]
    comp[seed] = True
    while stack:
        y, x = stack.pop()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if mask[ny, nx] and not comp[ny, nx]:
                comp[ny, nx] = True
                stack.append((ny, nx))

    # Moore-neighbour boundary trace.
    ys, xs = np.nonzero(comp)
    start = (int(ys.min()), int(xs[ys == ys.min()].min()))
    ring = [(-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1)]
    contour, cur, back = [start], start, 6
    while True:
        for i in range(1, 9):
            d = (back + i) % 8
            nxt = (cur[0] + ring[d][0], cur[1] + ring[d][1])
            if comp[nxt]:
                prev = ring[(d - 1) % 8]
                rel = (cur[0] + prev[0] - nxt[0], cur[1] + prev[1] - nxt[1])
                back = ring.index(rel)
                cur = nxt
                break
        if cur == start and len(contour) > 10:
            break
        contour.append(cur)
        if len(contour) > 100000:
            raise RuntimeError("trace did not close")

    pts = np.array([(x, y) for y, x in contour], dtype=float)

    def rdp(p, eps):
        if len(p) < 3:
            return p
        a, b = p[0], p[-1]
        ab = b - a
        norm = np.hypot(*ab) or 1.0
        dist = np.abs(ab[0] * (p[:, 1] - a[1]) - ab[1] * (p[:, 0] - a[0])) / norm
        i = int(dist.argmax())
        if dist[i] > eps:
            return np.vstack([rdp(p[: i + 1], eps)[:-1], rdp(p[i:], eps)])
        return np.array([a, b])

    half = len(pts) // 2
    simple = np.vstack([rdp(pts[: half + 1], 0.8)[:-1], rdp(pts[half:], 0.8)[:-1]])

    # Normalise into a 1000 x 1000 box centred on the glyph.
    lo, hi = simple.min(0), simple.max(0)
    scale = 1000 / (hi - lo).max()
    norm = (simple - (lo + hi) / 2) * scale + 500
    return smooth_contour(norm)


def smooth_contour(contour):
    """Fit a centripetal Catmull-Rom contour, retaining the emblem's sharp cut edges."""
    from math import acos, degrees, hypot, sqrt

    points = [(float(point[0]), float(point[1])) for point in contour]
    count = len(points)
    turns = []
    for i, point in enumerate(points):
        previous = points[(i - 2) % count]
        following = points[(i + 2) % count]
        before = (previous[0] - point[0], previous[1] - point[1])
        after = (following[0] - point[0], following[1] - point[1])
        before_len, after_len = hypot(*before), hypot(*after)
        cosine = sum(a * b for a, b in zip(before, after)) / (before_len * after_len)
        turns.append(180 - degrees(acos(max(-1.0, min(1.0, cosine)))))

    # Group neighboring samples around each intentional corner and keep its strongest point.
    sharp = [turn >= 60 for turn in turns]
    groups = []
    if any(sharp):
        if all(sharp):
            groups.append(list(range(count)))
        else:
            start = (sharp.index(False) + 1) % count
            current = []
            for offset in range(count):
                i = (start + offset) % count
                if sharp[i]:
                    current.append(i)
                elif current:
                    groups.append(current)
                    current = []
            if current:
                groups.append(current)
    corners = {max(group, key=turns.__getitem__) for group in groups}

    tangents = []
    for i, point in enumerate(points):
        if i in corners:
            tangents.append((0.0, 0.0))
            continue
        previous, following = points[(i - 1) % count], points[(i + 1) % count]
        before = (point[0] - previous[0], point[1] - previous[1])
        after = (following[0] - point[0], following[1] - point[1])
        before_dt = sqrt(hypot(*before))
        after_dt = sqrt(hypot(*after))
        before_velocity = (before[0] / before_dt, before[1] / before_dt)
        after_velocity = (after[0] / after_dt, after[1] / after_dt)
        divisor = before_dt + after_dt
        tangents.append((
            (before_velocity[0] * after_dt + after_velocity[0] * before_dt) / divisor,
            (before_velocity[1] * after_dt + after_velocity[1] * before_dt) / divisor,
        ))

    def cubic(start, control1, control2, end, t):
        inverse = 1 - t
        return tuple(
            inverse ** 3 * start[axis]
            + 3 * inverse ** 2 * t * control1[axis]
            + 3 * inverse * t ** 2 * control2[axis]
            + t ** 3 * end[axis]
            for axis in (0, 1)
        )

    def fmt(value):
        value = 0 if abs(value) < 0.005 else value
        return f"{value:.2f}".rstrip("0").rstrip(".")

    sampled = []
    segments = []
    for i, start in enumerate(points):
        end = points[(i + 1) % count]
        distance = hypot(end[0] - start[0], end[1] - start[1])
        interval = sqrt(distance)
        control1 = (
            start[0] + tangents[i][0] * interval / 3,
            start[1] + tangents[i][1] * interval / 3,
        )
        control2 = (
            end[0] - tangents[(i + 1) % count][0] * interval / 3,
            end[1] - tangents[(i + 1) % count][1] * interval / 3,
        )
        segments.append((control1, control2, end))
        sampled.extend(
            [round(value, 2) for value in cubic(start, control1, control2, end, step / 3)]
            for step in range(3)
        )

    path = "M" + f"{fmt(points[0][0])} {fmt(points[0][1])}"
    for control1, control2, end in segments:
        path += (
            f"C{fmt(control1[0])} {fmt(control1[1])} "
            f"{fmt(control2[0])} {fmt(control2[1])} {fmt(end[0])} {fmt(end[1])}"
        )
    return sampled, path + "Z"


def brand_assets():
    BRAND.mkdir(parents=True, exist_ok=True)

    # White wordmark with the original alpha, so CSS can tint it via mask-image.
    word = Image.open(ROOT / "SEVEN.png").convert("RGBA")
    word = word.crop(word.getbbox())
    white = Image.new("RGBA", word.size, (255, 255, 255, 0))
    white.putalpha(word.getchannel("A"))
    for width in (600, 2000):
        copy = white.copy()
        copy.thumbnail((width, width), Image.LANCZOS)
        copy.save(BRAND / f"wordmark-{width}.webp", "WEBP", quality=90, method=6)

    # "SEVEN'S" line only (without the script "studios"), for the footer.
    alpha = white.getchannel("A")
    rows = [alpha.crop((0, y, alpha.width, y + 1)).getbbox() is not None for y in range(alpha.height)]
    first_gap = next((y for y in range(1, len(rows)) if rows[y - 1] and not rows[y]), alpha.height)
    top = white.crop((0, 0, white.width, first_gap))
    top = top.crop(top.getbbox())
    print(f"wordmark top line: {top.size[0]}x{top.size[1]}")
    top.thumbnail((2400, 2400), Image.LANCZOS)
    top.save(BRAND / "wordmark-line.webp", "WEBP", quality=90, method=6)

    icon = Image.open(ROOT / "icon.png").convert("RGBA")
    icon = icon.crop(icon.getbbox())
    icon.thumbnail((640, 640), Image.LANCZOS)
    icon.save(BRAND / "badge-640.webp", "WEBP", quality=90, method=6)

    # the emblem now comes from the vector artwork: run `node gen_emblem.mjs` (write_emblem() is kept only for reference)


def write_emblem():
    try:
        points, path = trace_emblem()
    except ImportError:
        print("numpy not installed: keeping the existing emblem trace")
        return
    (BRAND / "emblem.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">'
        '<defs><linearGradient id="g" x1="0" x2="1"><stop stop-color="#9EA0AE"/>'
        '<stop offset="1" stop-color="#6D20F5"/></linearGradient></defs>'
        f'<path fill="url(#g)" d="{path}"/></svg>',
        encoding="utf-8",
    )
    js_dir = ROOT / "assets" / "js"
    js_dir.mkdir(parents=True, exist_ok=True)
    (js_dir / "emblem-data.js").write_text(
        "/* Generated by gen_thumbs.py from icon.png — the studio's own 'S'. */\n"
        f"window.SEVEN_EMBLEM = {{ path: '{path}', points: {json.dumps(points, separators=(',', ':'))} }};\n",
        encoding="utf-8",
    )
    print(f"emblem: {len(points)} smoothed points")


def video():
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    MEDIA.mkdir(parents=True, exist_ok=True)
    src = str(ROOT / "main.mp4")
    run = lambda *args: subprocess.run([ffmpeg, "-y", "-loglevel", "error", *args], check=True)
    common = ["-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p",
              "-preset", "slow", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "96k"]
    run("-ss", "3", "-i", src, "-vf", "fps=30,scale=1600:-2", "-crf", "24", *common, str(MEDIA / "studio-ident.mp4"))
    run("-ss", "3", "-i", src, "-vf", "fps=30,scale=854:-2", "-crf", "27", *common, str(MEDIA / "studio-ident-sm.mp4"))
    run("-ss", "9", "-i", src, "-frames:v", "1", "-vf", "scale=1600:-2", "-quality", "80",
        str(MEDIA / "studio-ident-poster.webp"))
    # 13 s homepage excerpt: close-up letterforms settling into the wordmark
    for name, width, crf in (("studio-loop", 1600, 24), ("studio-loop-sm", 854, 27)):
        run("-ss", "24", "-t", "13", "-i", src, "-vf", f"fps=30,scale={width}:-2", "-crf", str(crf),
            *common, str(MEDIA / f"{name}.mp4"))
    run("-ss", "33", "-i", src, "-frames:v", "1", "-vf", "scale=1600:-2", "-quality", "80",
        str(MEDIA / "studio-loop-poster.webp"))
    for i, second in enumerate((4, 9, 13, 20, 28, 43), 1):
        run("-ss", str(second), "-i", src, "-frames:v", "1", "-vf", "scale=640:-2", "-quality", "76",
            str(MEDIA / f"frame-{i}.webp"))
    print("video: done")


if __name__ == "__main__":
    portfolio_images()
    brand_assets()
    if "--video" in sys.argv:
        video()
