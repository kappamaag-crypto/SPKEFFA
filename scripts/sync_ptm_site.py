#!/usr/bin/env python3
"""Stage the checked PTM-only online build into the public site.

Usage: python scripts/sync_ptm_site.py /path/to/Calcul/CalccPTMbezOGZ/dist/online
"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
src = Path(sys.argv[1]).resolve(strict=True)
files = ("index.html", "style.css", "catalog.js", "app.js")
assets = {name: (src / name).read_bytes() for name in files}
bad_markers = (b"VERIFIED_POINTS", b"raw.githubusercontent.com", b"effa-ozh-v7", b"LKMCalculator2026/upload")
if any(marker in value for value in assets.values() for marker in bad_markers):
    raise SystemExit("Unexpected internal content: use the checked PTM-only online build.")
if b'calcptm-only-state-v1' not in assets["app.js"]:
    raise SystemExit("The calculator is not the PTM-only build.")
template = assets["index.html"].decode("utf-8")
if '<link rel="canonical" href="https://spk-effa.ru/ptm/">' not in template:
    raise SystemExit("The PTM build has an unexpected canonical address.")

# Use the site's existing counter, but don't include handoff fragments or record
# sessions on the calculator page. The offline source build has no tracking.
source = (root / "kalkulyatory.html").read_text(encoding="utf-8")
counter = re.search(r"<!-- Yandex\.Metrika counter -->\s*(<script\b[^>]*>.*?</script>)", source, re.S)
pixel = re.search(r"(<noscript>[^<]*<div><img src=\"https://mc\.yandex\.ru/watch/111090540\".*?</noscript>)", source, re.S)
if not counter or not pixel:
    raise SystemExit("Could not locate the site's Yandex Metrika snippet.")
script = (counter.group(1).replace("webvisor:true", "webvisor:false")
          .replace("clickmap:true", "clickmap:false").replace("trackLinks:true", "trackLinks:false")
          .replace("url: location.href", "url: location.origin + location.pathname"))
if any(s not in script for s in ("111090540", "webvisor:false", "url: location.origin + location.pathname")):
    raise SystemExit("The site's counter changed; review its URL and session settings.")
if template.count("</head>") != 1 or template.count("<body>") != 1:
    raise SystemExit("The calculator entry page has an unexpected structure.")
template = template.replace("</head>", "\n" + script + "\n</head>", 1)
template = template.replace("<body>", "<body>\n" + pixel.group(1) + "\n", 1)
assets["index.html"] = template.encode("utf-8")

dest = root / "ptm"
dest.mkdir(exist_ok=True)
for name, data in assets.items():
    (dest / name).write_bytes(data)
