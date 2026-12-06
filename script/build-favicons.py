#!/usr/bin/env python3
"""Build the favicon sprite used by the home link tiles.

    python3 script/build-favicons.py [--refresh]

Reads every URL out of _data/links.yml and resolves one icon per host:

    1. script/favicons-src/<host>.{png,jpg,jpeg,webp}  (checked in, wins always)
    2. https://www.google.com/s2/favicons?domain=<host>&sz=64
    3. https://icons.duckduckgo.com/ip3/<host>.ico
    4. https://<host>/favicon.ico
    5. the <link rel="...icon"> / apple-touch-icon advertised by the home page,
       only when everything above is smaller than 48px

Each icon is then trimmed of its transparent and uniform-colour margins and
scaled so that its long side fills nearly the whole 64px cell - favicons ship
at wildly different sizes (16px to 512px) and with arbitrary padding, so
without this the tiles look randomly sized. The result is packed into
images/favicons.webp (12 columns, WebP because the same picture as a PNG is
~3x bigger) plus:

    _data/favicons.yml      host -> sprite cell
    assets/css/favicons.css one background-position rule per cell

Hosts without an icon are simply left out of the map: _includes/home_page.html
and assets/js/home.js then render their first letter instead.

Downloads are cached in script/.favicon-cache/ so a rebuild only fetches newly
added hosts; pass --refresh to ignore that cache (needed after improving the
fetch logic). Requires Pillow (pip install pillow). The three artifacts are
committed, so the site build needs no Python and no network.
"""
import io
import os
import re
import sys
import urllib.parse
import urllib.request

try:
    from PIL import Image, ImageChops, ImageFilter
except ImportError:  # pragma: no cover - tooling only
    sys.exit("Pillow is required: pip install pillow")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COLS = 12
CELL = 64      # sprite cell size in pixels
DISPLAY = 34   # size the tile icon is drawn at (cells are 2x for retina)
FILL = CELL - 4  # long side of the drawn icon inside the cell (~1px gap at 34px)
MIN_TRIM = 4   # never trust a trim that leaves less than this

LINKS = os.path.join(ROOT, "_data", "links.yml")
SPRITE = os.path.join(ROOT, "images", "favicons.webp")
MAPPING = os.path.join(ROOT, "_data", "favicons.yml")
CSS = os.path.join(ROOT, "assets", "css", "favicons.css")
OVERRIDES = os.path.join(ROOT, "script", "favicons-src")
CACHE = os.path.join(ROOT, "script", ".favicon-cache")

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/124.0 Safari/537.36 Requested-With=navi-favicons"}


def hosts_from_links():
    text = open(LINKS, encoding="utf-8").read()
    hosts = set()
    for url in re.findall(r"^\s+url:\s*(\S+)\s*$", text, re.M):
        match = re.match(r"https?://([^/]+)", url)
        if match:
            hosts.add(match.group(1).lower())
    return sorted(hosts)


def read_url(url, limit):
    request = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(request, timeout=12) as response:
        return response.read(limit)


def decode(data):
    try:
        image = Image.open(io.BytesIO(data))
        image.load()
        return image.convert("RGBA")
    except Exception:
        return None


def probe(url, attempts=3):
    # a couple of retries per source: transient TLS/connect failures through the
    # proxy used to drop perfectly live sites into the letter fallback
    for _ in range(attempts):
        try:
            image = decode(read_url(url, 400000))
        except Exception:
            continue
        if image is not None and min(image.size) >= 8:
            return image
    return None


def advertised_icons(host):
    """Image URLs advertised by the site's own <link> tags, big ones first."""
    try:
        html = read_url("https://%s/" % host, 400000).decode("utf-8", "ignore")
    except Exception:
        return []
    found = []
    for tag in re.findall(r"<link\b[^>]*>", html, re.I):
        rel = re.search(r'rel\s*=\s*["\']?([^"\'>]+)', tag, re.I)
        href = re.search(r'href\s*=\s*["\']([^"\']+)', tag, re.I)
        if not rel or not href:
            continue
        kind = rel.group(1).lower()
        if "icon" not in kind:
            continue
        sizes = re.search(r'sizes\s*=\s*["\']?([^"\'>]+)', tag, re.I)
        side = 0
        if sizes:
            numbers = [int(n) for n in re.findall(r"(\d+)", sizes.group(1))]
            if numbers:
                side = max(numbers)
        if "apple-touch-icon" in kind:
            side = max(side, 180)
        found.append((side, urllib.parse.urljoin("https://%s/" % host, href.group(1))))
    found.sort(reverse=True)
    return [url for _, url in found[:3]]


def best_icon(host):
    """Largest icon we can find, preferring high-resolution sources."""
    candidates = [("https://www.google.com/s2/favicons?domain=%s&sz=64" % host,
                   "https://icons.duckduckgo.com/ip3/%s.ico" % host,
                   "https://%s/favicon.ico" % host)]
    best = None
    for url in candidates[0]:
        image = probe(url)
        if image and (best is None or min(image.size) > min(best.size)):
            best = image
        if best is not None and min(best.size) >= 56:
            return best
    if best is None or min(best.size) < 48:
        for url in advertised_icons(host):
            image = probe(url)
            if image and (best is None or min(image.size) > min(best.size)):
                best = image
            if best is not None and min(best.size) >= 96:
                break
    return best


def override_for(host):
    for extension in (".png", ".jpg", ".jpeg", ".webp"):
        path = os.path.join(OVERRIDES, host + extension)
        if os.path.exists(path):
            return path
    return None


def load(host, refresh):
    path = override_for(host)
    if path:
        return Image.open(path).convert("RGBA")
    cached = os.path.join(CACHE, host + ".png")
    if os.path.exists(cached) and not refresh:
        return Image.open(cached).convert("RGBA")
    image = best_icon(host)
    if image is None:
        return None
    os.makedirs(CACHE, exist_ok=True)
    image.save(cached, format="PNG")
    return image


def trim(image):
    """Drop transparent margins, then a uniform (usually white) border."""
    alpha_box = image.split()[3].getbbox()
    if alpha_box is None:
        return None
    image = image.crop(alpha_box)

    width, height = image.size
    corners = [image.getpixel(pos) for pos in
               ((0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1))]
    if not all(pixel[3] > 250 for pixel in corners):
        return image
    background = corners[0][:3]
    if any(max(abs(a - b) for a, b in zip(pixel[:3], background)) > 8 for pixel in corners[1:]):
        return image

    solid = Image.new("RGB", image.size, background)
    difference = ImageChops.difference(image.convert("RGB"), solid).convert("L")
    mask = difference.point(lambda value: 255 if value > 12 else 0)
    colour_box = mask.getbbox()
    if colour_box is None:
        return image
    if min(colour_box[2] - colour_box[0], colour_box[3] - colour_box[1]) < MIN_TRIM:
        return image
    return image.crop(colour_box)


def normalise(image):
    """Trim the icon, then scale it so its long side nearly touches the cell."""
    tile = trim(image)
    if tile is None:
        return None
    width, height = tile.size
    scale = FILL / float(max(width, height))
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    # premultiply before resizing: resizing RGBA straight bleeds dark fringes
    # into the transparent corners of the glyph
    scaled = tile.convert("RGBa").resize(size, Image.LANCZOS)
    if scale >= 1.5:
        # a 16px favicon blown up to 60px is pure mush; a light unsharp pass in
        # premultiplied space keeps the edges readable without ringing
        scaled = scaled.filter(ImageFilter.UnsharpMask(radius=1.0, percent=60, threshold=2))
    scaled = scaled.convert("RGBA")
    canvas = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    canvas.paste(scaled, ((CELL - size[0]) // 2, (CELL - size[1]) // 2), scaled)
    return canvas


def main():
    refresh = "--refresh" in sys.argv[1:]
    hosts = hosts_from_links()
    print("%d hosts" % len(hosts))

    icons = {}
    missing = []
    for host in hosts:
        image = load(host, refresh)
        tile = normalise(image) if image is not None else None
        if tile is None:
            missing.append(host)
        else:
            icons[host] = tile

    print("%d icons, %d without (they fall back to their first letter)" % (len(icons), len(missing)))
    for host in missing:
        print("  no icon:", host)

    order = sorted(icons)
    rows = max(1, (len(order) + COLS - 1) // COLS)
    sprite = Image.new("RGBA", (COLS * CELL, rows * CELL), (0, 0, 0, 0))
    cells = {}
    for index, host in enumerate(order):
        sprite.paste(icons[host], ((index % COLS) * CELL, (index // COLS) * CELL))
        cells[host] = index

    os.makedirs(os.path.dirname(SPRITE), exist_ok=True)
    sprite.save(SPRITE, format="WEBP", quality=95, alpha_quality=100, method=6)
    print("sprite: %dx%d, %d bytes" % (sprite.width, sprite.height, os.path.getsize(SPRITE)))

    with open(MAPPING, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("# Generated by script/build-favicons.py - do not edit by hand.\n")
        handle.write("# host -> cell index in images/favicons.webp (%d columns, %dx%d px cells)\n"
                     % (COLS, CELL, CELL))
        for host in order:
            handle.write('"%s": %d\n' % (host, cells[host]))

    with open(CSS, "w", encoding="utf-8", newline="\n") as handle:
        handle.write("/* Generated by script/build-favicons.py - do not edit by hand. */\n")
        handle.write(".navi-tile-icon {\n")
        handle.write("    background-image: url('/images/favicons.webp');\n")
        handle.write("    background-repeat: no-repeat;\n")
        handle.write("    background-size: %dpx auto;\n" % (COLS * DISPLAY))
        handle.write("}\n")
        for host in order:
            index = cells[host]
            handle.write(".navi-tile-icon.fav-%d { background-position: -%dpx -%dpx; }\n"
                         % (index, (index % COLS) * DISPLAY, (index // COLS) * DISPLAY))

    print("wrote %s, %s and %s" % (os.path.relpath(SPRITE, ROOT), os.path.relpath(MAPPING, ROOT),
                                   os.path.relpath(CSS, ROOT)))


if __name__ == "__main__":
    main()
