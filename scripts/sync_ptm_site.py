#!/usr/bin/env python3
"""Stage the checked PTM-only online build into the public site.

Usage: python scripts/sync_ptm_site.py /path/to/Calcul/CalccPTMbezOGZ/dist/online
"""
import json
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
# Reuse the public site's header and menu. Keep the calculator's standalone header
# in Calcul, and isolate its similarly named contact styles in the site export.
header = re.search(r"<header\b.*?</header>", source, re.S)
standalone = re.compile(r'<header class="site-header">.*?</header>', re.S)
if not header or len(standalone.findall(template)) != 1:
    raise SystemExit("Could not locate the site or standalone PTM header.")
site_header = header.group().replace('class="header"', 'class="header ptm-site-header no-print"', 1)
required_nav = ('href="/blank/"', 'href="/ognezaschita/"', 'href="/veksa/"',
                'href="/kalkulyatory.html"', 'href="/raschet.html"',
                'href="/#about"', 'href="/#contacts"')
if any(link not in site_header for link in required_nav):
    raise SystemExit("The shared site header must contain the complete static navigation before PTM import.")
template = standalone.sub(lambda _: site_header, template)
template = template.replace("</body>", '<script src="/js/nav.js?v=20261205-header-fallback" data-header-only></script></body>', 1)
style = assets["style.css"].decode("utf-8")
style = re.sub(r"\.(header-(?:contacts|messengers|phone)|msg-(?:btn|wa|tg|max))\b",
               r".standalone-\1", style)
# Extend the existing worksheet card view to tablet widths; keep the two
# glossary declarations at their original breakpoint and do not alter printing.
cards = re.compile(r"@media\(max-width:680px\)\{(#bomTable[^\n]*?)(\.help-glossary[^\n]+)")
style, card_count = cards.subn(
    r"@media screen and (max-width:1229px){\1}\n@media(max-width:680px){\2", style, count=1)
if card_count != 1:
    raise SystemExit("Review the tablet worksheet layout: the source CSS changed.")
assets["style.css"] = style.encode("utf-8")
title = "Калькулятор ПТМ онлайн: приведённая толщина металла | СПК ЭФФА"
description = ("Рассчитайте ПТМ, обогреваемый периметр и площадь металлоконструкций. "
               "Выберите грани профиля на схеме и скачайте ведомость Excel.")
template = re.sub(r"<title>[^<]+</title>", f"<title>{title}</title>", template, count=1)
for attribute, value in (('name="description"', description), ('property="og:description"', description),
                         ('property="og:title"', title)):
    template = re.sub(rf'<meta {attribute} content="[^"]*">', f'<meta {attribute} content="{value}">', template, count=1)
crumb = (
    '<nav class="ptm-breadcrumb no-print" aria-label="Хлебные крошки">'
    '<a href="/">Главная</a><span aria-hidden="true">/</span>'
    '<a href="/kalkulyatory.html">Калькуляторы</a><span aria-hidden="true">/</span>'
    '<span aria-current="page">ПТМ</span></nav>'
)
intro = (
    '<section class="page-intro"><div class="page-intro-inner">' + crumb +
    '<h1>Калькулятор приведённой толщины металла (ПТМ)</h1>'
    '<p class="ptm-lead">Рассчитайте ПТМ и площадь поверхности. Выберите профиль и обогреваемые грани на схеме, '
    'соберите позиции в ведомость и скачайте Excel.</p>'
    '<p class="ptm-scope">Калькулятор не подбирает огнезащиту. Размеры и контур сверяйте по чертежам и первичным документам.</p>'
    '</div></section>'
)
template, intro_count = re.subn(r'<section class="page-intro">.*?</section>', lambda _: intro, template, flags=re.S)
if intro_count != 1:
    raise SystemExit("Could not locate the PTM page introduction.")
breadcrumb_json = json.dumps({
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    "itemListElement": [
        {"@type": "ListItem", "position": position, "name": label, "item": "https://spk-effa.ru" + path}
        for position, (label, path) in enumerate(
            [("Главная", "/"), ("Калькуляторы", "/kalkulyatory.html"), ("ПТМ", "/ptm/")], 1)
    ],
}, ensure_ascii=False)
template = template.replace("</head>", '<script type="application/ld+json">' + breadcrumb_json + '</script>\n</head>', 1)
template = template.replace('href="style.css"', 'href="style.css?v=20261205-shared-header"', 1)
# The PTM stylesheet is followed by the shared header stylesheet so imports keep
# the exact main-site header gutters and menu rules after every regeneration.
template = re.sub(r'<link rel="stylesheet" href="/css/(?:site-header|ptm-page)\.css(?:\?[^\"]*)?">\s*', '', template)
template = template.replace("</head>", '<link rel="stylesheet" href="/css/ptm-page.css?v=20261205">\n<link rel="stylesheet" href="/css/site-header.css?v=20261205-header-fallback">\n</head>', 1)
template = template.replace("</head>", "\n" + script + "\n</head>", 1)
template = template.replace("<body>", "<body>\n" + pixel.group(1) + "\n", 1)
assets["index.html"] = template.encode("utf-8")

dest = root / "ptm"
dest.mkdir(exist_ok=True)
for name, data in assets.items():
    (dest / name).write_bytes(data)
