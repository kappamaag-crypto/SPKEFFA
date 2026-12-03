"""Check the main site's responsive grids without changing the standalone PTM page."""
import os
import sys
from playwright.sync_api import sync_playwright

base = sys.argv[1].rstrip("/")
pages = {
    "/": [".products-grid", ".header-inner", ".hero-lead", ".faq-list"],
    "/blank/": [".products-grid"],
    "/blank/universal.html": [".table-wrap", ".product-content .container"],
    "/kalkulyatory.html": [".ptm-mini", ".calc-grid", ".calc-tools-container"],
    "/ptm/": [".header-inner"],
}

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 607, 608, 639, 640, 649, 650, 768, 1023, 1024, 1440):
        page = browser.new_page(viewport={"width": width, "height": 900})
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        for path, selectors in pages.items():
            assert page.goto(base + path, wait_until="load").ok, path
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), (path, width)
            layout = page.evaluate("""selectors => Object.fromEntries(selectors.map(s => {
                const e = document.querySelector(s), r = e.getBoundingClientRect();
                const c = getComputedStyle(e);
                return [s, {left:r.left, right:r.right, width:r.width,
                             padding:c.paddingLeft, columns:c.gridTemplateColumns.split(' ').length}];
            }))""", selectors)
            for box in layout.values():
                assert 0 <= box["left"] < box["right"] <= width, (path, width, box)
            if path == "/ptm/":
                assert layout[".header-inner"]["width"] == min(width, 1140), (path, width, layout)
                assert page.locator('link[href="/css/style.css"]').count() == 0
            elif path == "/":
                assert layout[".header-inner"]["padding"] == ("16px" if width < 1200 else "24px")
                assert layout[".faq-list"]["width"] == min(width-32, 800)
                if width <= 639:
                    assert layout[".products-grid"]["left"] == 12
                    assert layout[".hero-lead"]["left"] == 16
            elif path == "/blank/universal.html":
                if width <= 639:
                    assert layout[".table-wrap"]["left"] == 12
                    assert layout[".product-content .container"]["padding"] == "16px"
            elif path == "/kalkulyatory.html":
                if width <= 639:
                    assert layout[".ptm-mini"]["left"] == 12 and layout[".calc-grid"]["left"] == 12
                if 650 <= width <= 1023:
                    assert layout[".calc-grid"]["columns"] == 2, (width, layout)
            if 608 <= width <= 1023 and ".products-grid" in layout:
                assert layout[".products-grid"]["columns"] == 2, (path, width, layout)
        page.close()
        print(f"{width} px: responsive catalogs, tables, calculators and unchanged PTM header passed", flush=True)
    browser.close()
