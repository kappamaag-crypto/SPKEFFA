"""Smoke test of controls, worksheet and navigation across PTM page widths."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 600, 681, 768, 901, 980, 1024, 1061, 1200, 1230, 1440, 1920):
        page = browser.new_page(viewport={"width": width, "height": 650}, has_touch=width <= 1024)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(base + "/ptm/#ptm=1&mode=dimensions&type=plate&t=10&faces=top,bottom", wait_until="networkidle").ok
        expect(page.locator("#geoPtm")).to_have_text("5,000")
        toggle = page.get_by_role("banner").get_by_role("button", name="Меню")
        if width <= 980:
            toggle.click()
            expect(page.get_by_role("banner").get_by_role("link", name="Калькуляторы")).to_be_visible()
            toggle.click()
        else:
            assert page.evaluate("""() => {
                const r=s=>document.querySelector(s).getBoundingClientRect();
                return r('.nav a').left >= r('.logo').right &&
                    r('.nav a:last-child').right <= r('.header-contacts').left;
            }"""), width
        assert page.locator("#profileSvg").bounding_box()["width"] >= min(240, width - 58), width
        page.locator("#quickAdd").click()
        row = page.locator("#bomRows tr").last
        assert row.evaluate("(el) => getComputedStyle(el).display") == ("grid" if width < 1230 else "table-row"), width
        page.get_by_role("textbox", name="Марка конструкции, позиция 1").fill("Л-1")
        assert page.evaluate("""() => {
            const wrap=document.querySelector('#bomTable').parentElement;
            return document.documentElement.scrollWidth === innerWidth && wrap.scrollWidth <= wrap.clientWidth + 1;
        }"""), width
        if width in (320, 768, 1440):
            with page.expect_download() as downloaded:
                page.locator("#exportXlsx").click()
            assert downloaded.value.suggested_filename.endswith(".xlsx")
        if width in (320, 390):
            assert page.goto(base + "/kalkulyatory.html", wait_until="networkidle").ok
            assert page.locator(".calc-grid").evaluate("(el) => el.scrollWidth === el.clientWidth"), width
        assert not errors, (width, errors)
        page.close()
        print(f"{width} px: PTM, header and worksheet passed", flush=True)
