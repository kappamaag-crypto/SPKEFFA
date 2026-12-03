"""Browser smoke test: python scripts/test_ptm_mini.py http://127.0.0.1:8898"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=width < 700)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(base + "/kalkulyatory.html", wait_until="networkidle").ok
        panel = page.get_by_role("region", name="Быстрый расчёт ПТМ")
        expect(panel).to_be_visible(timeout=2000)
        assert panel.bounding_box()["y"] < page.locator(".calc-grid").bounding_box()["y"]
        profile = panel.get_by_label("Типоразмер")
        expect(profile).to_have_value("18М")
        assert profile.locator("option").count() == 12
        ptm = panel.locator("[data-ptm-value]")
        perimeter = panel.locator("[data-ptm-perimeter]")
        expect(ptm).to_have_text("4,902")
        expect(perimeter).to_have_text("671,122")
        svg = panel.locator("svg")
        svg.scroll_into_view_if_needed()
        x, y = svg.evaluate("""el => {
            const point = new DOMPoint(105, 19).matrixTransform(el.getScreenCTM());
            return [point.x, point.y];
        }""")
        assert page.evaluate("([x, y]) => document.elementFromPoint(x, y).dataset.ptmHit", [x, y]) == "top"
        if width < 700:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)
        expect(ptm).to_have_text("5,661")
        expect(perimeter).to_have_text("581,122")
        top = panel.get_by_role("button", name="Верхняя грань", exact=True)
        expect(top).to_have_attribute("aria-pressed", "false")
        expect(panel.locator("[data-ptm-line=top]")).to_have_attribute("data-active", "false")
        top.focus()
        page.keyboard.press("Space")
        expect(top).to_have_attribute("aria-pressed", "true")
        expect(ptm).to_have_text("4,902")
        for label in ("Верхняя грань", "Правая грань", "Нижняя грань", "Левая грань"):
            panel.get_by_role("button", name=label, exact=True).click()
        expect(ptm).to_have_text("—")
        expect(panel.get_by_role("status")).to_contain_text("Выберите хотя бы одну")
        profile.select_option("14С")
        expect(ptm).to_have_text("3,882")
        expect(perimeter).to_have_text("553,798")
        assert panel.get_by_role("link", name="Полная версия ПТМ").count() == 0
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert not errors, errors
        page.locator("#wft_dft").fill("120")
        page.locator("#wft_vs").fill("60")
        expect(page.locator("#wft_out")).to_contain_text("200")
        print(f"{width}px: PTM, perimeter interaction, keyboard, reset, no overflow, WFT regression passed")
        page.close()
