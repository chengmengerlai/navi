#!/usr/bin/env python3
"""Build the pool of random background images used by the home page toggle.

    python3 script/build-backgrounds.py

Asks the Wallhaven search API for SFW wallpapers at least 1920x1080 and writes
_data/backgrounds.yml, grouped and commented by the keyword that produced each
entry. The home page embeds that list as window.NAVI_BACKGROUNDS and blurs the
picture layer, so what matters is the colour mood, not the detail.

Every candidate is checked against its thumbnail before it is kept: very bright
images wash out the white masthead text, very dark ones are invisible, and
heavily saturated art fights the site (blurring does not fix a screaming red).
Wallhaven's JSON API sends no CORS header, so the visitor's browser can never
read these results itself; the picture is hotlinked straight from
w.wallhaven.cc, which allows cross-site use and caches for 30 days.

No API key is needed: anonymous searches return SFW results only, which is why
purity=100 is pinned below. Re-run this when the pool should change; the output
is committed, so the site build needs neither Python nor network.
"""
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request

try:
    from PIL import Image, ImageStat
except ImportError:  # pragma: no cover - tooling only
    sys.exit("Pillow is required: pip install pillow")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUTPUT = os.path.join(ROOT, "_data", "backgrounds.yml")

API = "https://wallhaven.cc/api/v1/search"
MAX_SIZE = 900000     # skip wallpapers over ~900 KB: they are slow as a background
MAX_LUMA = 165        # brighter than this and the white masthead text disappears
MIN_LUMA = 25         # darker than this and there is nothing to see
MAX_SATURATION = 110  # 0-255 HSV; above this the picture fights the site
PAUSE = 0.5           # seconds between API calls (the API allows 45 per minute)

UA = {"User-Agent": "euarne-navi/1.0 (+https://navi.euarne.com)"}

GROUPS = [
    {
        "title": "风景照片",
        "count": 100,
        "categories": "100",              # General only
        "keywords": ["landscape", "scenery", "mountains", "sky", "clouds", "ocean",
                     "forest", "night", "minimal", "abstract", "gradient", "mist"],
        "sorting": "toplist",
        "topRange": "1y",
    },
    {
        "title": "动漫 · 女性角色",
        "count": 40,
        "categories": "010",              # Anime only
        "keywords": ["anime girls"],
        "sorting": "toplist",
        "topRange": "1y",
    },
    {
        "title": "动漫 · 萌系",
        "count": 40,
        "categories": "010",
        # the "moe" tag only has ~10 SFW wallpapers at this size, so the bucket
        # falls through to the closest sibling tags to reach 40
        "keywords": ["moe", "kawaii", "cute", "chibi"],
        "sorting": "random",
    },
    {
        "title": "动漫 · 风景",
        "count": 20,
        "categories": "010",
        "keywords": ["sky", "clouds", "scenery", "landscape"],
        "sorting": "random",
    },
]


def fetch(keyword, group, page):
    params = {
        "q": keyword,
        "categories": group["categories"],
        "purity": "100",
        "atleast": "1920x1080",
        "ratios": "16x9",
        "sorting": group["sorting"],
        "page": page,
    }
    if group.get("topRange"):
        params["topRange"] = group["topRange"]
    url = API + "?" + urllib.parse.urlencode(params)
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(request, timeout=25) as response:
                return json.loads(response.read(2_000_000).decode("utf-8"))
        except urllib.error.HTTPError as error:
            if error.code == 429:
                time.sleep(5 + attempt * 5)
                continue
            return None
        except Exception:
            time.sleep(2)
    return None


def inspect(thumbnail):
    """Mean luminance and saturation of a thumbnail, or None when unreadable."""
    for attempt in range(2):
        try:
            request = urllib.request.Request(thumbnail, headers=UA)
            with urllib.request.urlopen(request, timeout=20) as response:
                image = Image.open(io.BytesIO(response.read(500000))).convert("RGB")
            image.thumbnail((96, 96))
            luma = ImageStat.Stat(image.convert("L")).mean[0]
            saturation = ImageStat.Stat(image.convert("HSV").split()[1]).mean[0]
            return luma, saturation
        except Exception:
            time.sleep(1)
    return None


def fits(stats):
    luma, sat = stats
    return MIN_LUMA <= luma <= MAX_LUMA and sat <= MAX_SATURATION


def penalty(stats):
    """How far outside the comfort zone a rejected picture is (lower is better)."""
    luma, sat = stats
    distance = 0
    if luma < MIN_LUMA:
        distance += MIN_LUMA - luma
    elif luma > MAX_LUMA:
        distance += luma - MAX_LUMA
    if sat > MAX_SATURATION:
        distance += sat - MAX_SATURATION
    return distance


def collect(group, seen):
    accepted = []
    spare = []
    for keyword in group["keywords"]:
        for page in range(1, 40):
            if len(accepted) >= group["count"]:
                return accepted, spare
            payload = fetch(keyword, group, page)
            if not payload or not payload.get("data"):
                break
            for item in payload["data"]:
                if len(accepted) >= group["count"]:
                    break
                identifier = item["id"]
                if identifier in seen:
                    continue
                if int(item.get("file_size") or 0) > MAX_SIZE:
                    continue
                seen.add(identifier)
                stats = inspect(item["thumbs"]["large"])
                if stats is None:
                    continue
                entry = {
                    "url": item["path"],
                    "color": (item["colors"] or ["#1B1C1D"])[0],
                }
                if fits(stats):
                    accepted.append(entry)
                else:
                    spare.append((penalty(stats), entry))
            time.sleep(PAUSE)
        print("  %-16s %3d / %3d" % (keyword, len(accepted), group["count"]))
    return accepted, spare


def main():
    total = sum(group["count"] for group in GROUPS)
    print("collecting %d wallpapers in %d groups" % (total, len(GROUPS)))

    collected = []
    seen = set()
    for group in GROUPS:
        print("%s (%d)" % (group["title"], group["count"]))
        accepted, spare = collect(group, seen)
        if len(accepted) < group["count"] and spare:
            # never end up with a half-empty pool: backfill with the least bad
            spare.sort(key=lambda pair: pair[0])
            shortfall = group["count"] - len(accepted)
            print("  backfilling %d from the rejected pile" % shortfall)
            accepted.extend(entry for _, entry in spare[:shortfall])
        collected.append((group, accepted))
        print("  -> %d" % len(accepted))

    written = 0
    with open(OUTPUT, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("# Generated by script/build-backgrounds.py - do not edit by hand.\n")
        handle.write("#\n")
        handle.write("# Random SFW wallpapers from Wallhaven (>=1920x1080, 16:9, each under %d KB),\n"
                     % (MAX_SIZE // 1000))
        handle.write("# grouped by the keyword that produced them. The home page blurs this layer,\n")
        handle.write("# so the entries were kept for their colour mood: luminance %d-%d, saturation <= %d.\n"
                     % (MIN_LUMA, MAX_LUMA, MAX_SATURATION))
        for group, entries in collected:
            handle.write("#\n")
            handle.write("# %s -- %d wallpapers\n" % (group["title"], len(entries)))
            handle.write("#   keywords : %s\n" % ", ".join(group["keywords"]))
            handle.write("#   query    : categories=%s, purity=100, sorting=%s%s, atleast=1920x1080, ratios=16x9\n"
                         % (group["categories"], group["sorting"],
                            (", topRange=" + group["topRange"]) if group.get("topRange") else ""))
            for entry in entries:
                handle.write("- url: %s\n  color: '%s'\n" % (entry["url"], entry["color"]))
                written += 1

    print("wrote %s with %d wallpapers, %d bytes"
          % (os.path.relpath(OUTPUT, ROOT), written, os.path.getsize(OUTPUT)))


if __name__ == "__main__":
    main()
