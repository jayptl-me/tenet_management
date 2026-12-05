#!/usr/bin/env python3
"""Prove each light/dark pair is genuinely two frames.

For every <name>-light.png / <name>-dark.png in a folder:
  - sha256 of each file, and whether they differ (two identical files is the failure)
  - mean luminance of each (a dark frame must be materially darker)
  - percentage of pixels differing by more than 8 levels, and mean absolute difference
  - the mode recorded in results.json BEFORE and AFTER the shutter for that frame
Exit 0 only when every pair differs by hash, differs in pixels, the dark frame is darker by a
real margin, and every dark frame recorded modeBefore = modeAfter = "dark".
"""
import sys, os, json, hashlib, glob

from PIL import Image, ImageChops

NEED_LUMA_GAP = 40.0
NEED_PIXEL_DIFF = 20.0


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def mean_luma(im):
    g = im.convert("L")
    px = list(g.getdata())
    return sum(px) / len(px)


def main(folder):
    results = {}
    rp = os.path.join(folder, "results.json")
    if os.path.exists(rp):
        with open(rp) as f:
            for fr in json.load(f).get("frames", []):
                results[fr["file"]] = fr

    names = sorted({os.path.basename(p).rsplit("-", 1)[0] for p in glob.glob(os.path.join(folder, "*-light.png"))})
    names = [n for n in names if not n.startswith("_")]
    ok = True
    rows = []
    for n in names:
        lp = os.path.join(folder, f"{n}-light.png")
        dp = os.path.join(folder, f"{n}-dark.png")
        if not (os.path.exists(lp) and os.path.exists(dp)):
            rows.append(f"{n}: MISSING one half")
            ok = False
            continue
        sl, sd = sha(lp), sha(dp)
        li, di = Image.open(lp).convert("RGB"), Image.open(dp).convert("RGB")
        if li.size != di.size:
            rows.append(f"{n}: SIZE differs {li.size} vs {di.size}")
            ok = False
            continue
        ll, dl = mean_luma(li), mean_luma(di)
        diff = ImageChops.difference(li, di).convert("L")
        px = list(diff.getdata())
        changed = sum(1 for v in px if v > 8)
        pct = 100.0 * changed / len(px)
        mad = sum(px) / len(px)
        rec = results.get(f"{n}-dark.png", {})
        dl_before = rec.get("modeBefore", rec.get("dataMode"))
        dl_after = rec.get("modeAfter")
        checks = {
            "hash_differs": sl != sd,
            "pixels_differ": pct >= NEED_PIXEL_DIFF,
            "dark_is_darker": (ll - dl) >= NEED_LUMA_GAP,
            "dark_mode_recorded": dl_before == "dark" and dl_after == "dark",
        }
        if not all(checks.values()):
            ok = False
        rows.append(
            f"{n}\n"
            f"  light {os.path.basename(lp)}  sha {sl[:16]}  luma {ll:6.1f}  {os.path.getsize(lp)}B\n"
            f"  dark  {os.path.basename(dp)}  sha {sd[:16]}  luma {dl:6.1f}  {os.path.getsize(dp)}B\n"
            f"  luma gap {ll - dl:6.1f}   pixels changed {pct:5.1f}%   mean |diff| {mad:5.1f}   "
            f"dataMode before/after={dl_before!r}/{dl_after!r}\n"
            f"  {'PASS' if all(checks.values()) else 'FAIL ' + str([k for k, v in checks.items() if not v])}"
        )
    print(f"pair check for {folder}: {len(names)} pairs, {'ALL PASS' if ok else 'FAILURES'}\n")
    print("\n".join(rows))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "."))
