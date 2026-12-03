"""Integration smoke test: python scripts/test_ptm_handoff.py http://127.0.0.1:8901"""
import os
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=width < 700)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(base + "/kalkulyatory.html", wait_until="networkidle").ok
        mini = page.get_by_role("region", name="Быстрый расчёт ПТМ")
        button = mini.get_by_role("link", name="Открыть полную версию")
        expect(button).to_be_visible(timeout=2000)
        expect(mini.locator("[data-ptm-value]")).to_have_text("4,902")
        mini.get_by_role("button", name="Верхняя грань", exact=True).click()
        expect(mini.locator("[data-ptm-value]")).to_have_text("5,661")
        expect(mini.locator("[data-ptm-perimeter]")).to_have_text("581,122")
        button.click()
        page.wait_for_url("**/ptm/#*")
        assert urlparse(page.url).path == "/ptm/"
        expect(page.locator("#catalogMark")).to_have_value("ГОСТ 19425-74|i|18М")
        expect(page.locator("#geoPtm")).to_have_text("5,661")
        expect(page.locator("#edgeSummary")).to_contain_text("581,122")
        expect(page.locator("#bomRows")).to_contain_text("Добавьте профиль")
        page.locator("#quickAdd").click()
        expect(page.get_by_role("textbox", name="Марка конструкции, позиция 1")).to_have_value("18М")
        with page.expect_download() as downloaded:
            page.locator("#exportXlsx").click()
        assert downloaded.value.suggested_filename.endswith(".xlsx")

        assert page.goto(base + "/kalkulyatory.html", wait_until="networkidle").ok
        mini.get_by_label("Тип профиля").select_option("plate")
        mini.get_by_label("Толщина листа, мм").fill("10")
        mini.get_by_role("button", name="Верхняя плоскость").click()
        expect(mini.locator("[data-ptm-value]")).to_have_text("10,000")
        button.click()
        page.wait_for_url("**/ptm/#*")
        expect(page.locator("#geoPtm")).to_have_text("10,000")
        expect(page.get_by_role("textbox", name="Марка конструкции, позиция 1")).to_have_value("18М")
        assert not errors, errors
        print(f"{width}px: catalog and plate handoffs, valid BOM and XLSX, no JS errors")
        page.close()
