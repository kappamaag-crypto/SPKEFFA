"""Browser smoke test: python scripts/test_ptm_mini.py http://127.0.0.1:8898"""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 1280):
        page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=width < 700)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(base + "/kalkulyatory.html", wait_until="networkidle").ok
        panel = page.get_by_role("region", name="Быстрый расчёт ПТМ")
        expect(panel).to_be_visible(timeout=2000)
        assert panel.bounding_box()["y"] < page.locator(".calc-grid").bounding_box()["y"]
        sections = [panel.locator(s) for s in (".ptm-pick", ".ptm-sketch", ".ptm-result")]
        expect(panel.get_by_role("heading", level=3)).to_have_text(
            ["Профиль", "Обогреваемый контур", "Результат"]
        )
        for heading in panel.get_by_role("heading", level=3).all():
            expect(heading).to_have_css("text-align", "center")
        boxes = [section.bounding_box() for section in sections]
        if width <= 760:
            assert boxes[0]["y"] < boxes[1]["y"] < boxes[2]["y"], boxes
        else:
            assert boxes[0]["x"] < boxes[1]["x"] < boxes[2]["x"], boxes
        for button in ("Ручной ввод", "Верхняя грань"):
            assert panel.get_by_role("button", name=button, exact=True).bounding_box()["height"] >= 44
        typ = panel.get_by_label("Тип профиля")
        std = panel.get_by_label("Стандарт")
        mark = panel.get_by_label("Типоразмер")
        expect(typ).to_have_value("i")
        assert typ.locator("option").count() >= 5
        assert std.locator("option").count() > 1
        expect(mark).to_have_value("18М")
        search = panel.get_by_label("Поиск размера")
        for query, expected in (("18M", "18М"), ("18м", "18М"), ("20C", "20С"), ("20с", "20С")):
            search.fill(query)
            expect(mark).to_have_value(expected, timeout=1000)
        search.fill("18M")
        search.fill("")
        value = panel.locator("[data-ptm-value]")
        perimeter = panel.locator("[data-ptm-perimeter]")
        expect(value).to_have_text("4,902")
        expect(perimeter).to_have_text("671,122")
        area_m = panel.locator("[data-ptm-s-per-meter]")
        area_t = panel.locator("[data-ptm-s-per-tonne]")
        expect(area_m).to_have_text("0,671", timeout=1000)
        expect(area_t).to_have_text("26,012", timeout=1000)
        svg = panel.locator("svg")
        svg.scroll_into_view_if_needed()
        x, y = svg.evaluate("""el => {
            const point = new DOMPoint(105, 19).matrixTransform(el.getScreenCTM());
            return [point.x, point.y];
        }""")
        assert page.evaluate("([x,y]) => document.elementFromPoint(x,y).dataset.ptmHit", [x,y]) == "top"
        (page.touchscreen.tap if width < 700 else page.mouse.click)(x, y)
        expect(value).to_have_text("5,661")
        expect(perimeter).to_have_text("581,122")
        expect(area_m).to_have_text("0,581")
        expect(area_t).to_have_text("22,524")
        top = panel.get_by_role("button", name="Верхняя грань", exact=True)
        expect(top).to_have_attribute("aria-pressed", "false")
        top.focus()
        page.keyboard.press("Space")
        expect(value).to_have_text("4,902")
        typ.select_option("pipe")
        expect(panel.locator("[data-ptm-silhouette]")).to_have_attribute("data-shape", "pipe")
        expect(value).not_to_have_text("—")
        panel.get_by_role("button", name="Весь наружный контур").click()
        expect(value).to_have_text("—")
        typ.select_option("angle")
        std.select_option("DIN EN 10056-1:1998")
        mark.select_option("20 x 20 x 3")
        for query in ("20х20х3", "20Х20Х3", "20x20x3", "20X20X3", "20×20×3"):
            search.fill(query)
            expect(mark).to_have_value("20 x 20 x 3")
        expect(value).to_have_text("—")
        manual = panel.get_by_label("Периметр по чертежу, мм")
        expect(manual).to_be_visible()
        manual.fill("100")
        expect(perimeter).to_have_text("100,000")
        expect(value).not_to_have_text("—")
        typ.select_option("plate")
        expect(std).not_to_be_visible()
        thickness = panel.get_by_label("Толщина листа, мм")
        thickness.fill("10")
        expect(value).to_have_text("5,000")
        expect(area_m).to_have_text("—")
        expect(area_t).to_have_text("25,478")
        panel.get_by_label("Ширина листа или полосы, мм").fill("500")
        expect(area_m).to_have_text("1,000")
        expect(perimeter).not_to_be_visible()
        panel.get_by_role("button", name="Верхняя плоскость").click()
        expect(value).to_have_text("10,000")
        expect(area_m).to_have_text("0,500")
        expect(area_t).to_have_text("12,739")
        panel.get_by_role("button", name="Нижняя плоскость").click()
        expect(value).to_have_text("—")
        expect(area_m).to_have_text("0,000")
        expect(area_t).to_have_text("0,000")
        typ.select_option("custom")
        panel.get_by_label("Площадь сечения, см²").fill("20")
        panel.get_by_label("Обогреваемый периметр, мм").fill("400")
        expect(value).to_have_text("5,000")
        expect(area_m).to_have_text("0,400")
        expect(area_t).to_have_text("25,478")
        typ.select_option("i")
        panel.get_by_role("button", name="Ручной ввод", exact=True).click()
        expect(std).not_to_be_visible()
        for label, amount in (
            ("Высота h, мм", "100"), ("Ширина полки b, мм", "60"),
            ("Толщина стенки tw, мм", "6"), ("Толщина полки tf, мм", "8"),
            ("Радиус R, мм", "0"),
        ):
            panel.get_by_label(label, exact=True).fill(amount)
        expect(value).to_have_text("3,421")
        panel.get_by_role("button", name="Верхняя грань", exact=True).click()
        expect(value).to_have_text("3,978")
        panel.get_by_label("Радиус R, мм", exact=True).fill("500")
        expect(value).to_have_text("—")
        panel.get_by_role("button", name="Выбрать из сортамента", exact=True).click()
        expect(std).to_be_visible()
        expect(value).to_have_text("4,902")
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert not errors, errors
        page.locator("#wft_dft").fill("120")
        page.locator("#wft_vs").fill("60")
        expect(page.locator("#wft_out")).to_contain_text("200")
        print(f"{width}px: catalog, clickable edges, sheet, custom A/P, manual dimensions, and WFT passed")
        page.close()
    page = browser.new_page(viewport={"width": 390, "height": 900}, has_touch=True)
    page.route("**/data/ptm-mini-catalog.json?*", lambda route: route.abort())
    assert page.goto(base + "/kalkulyatory.html", wait_until="domcontentloaded").ok
    panel = page.get_by_role("region", name="Быстрый расчёт ПТМ")
    expect(panel.locator("[data-ptm-load]")).to_contain_text("Ручной ввод работает")
    panel.get_by_label("Тип профиля").select_option("plate")
    panel.get_by_label("Толщина листа, мм").fill("8")
    expect(panel.locator("[data-ptm-value]")).to_have_text("4,000")
    print("Manual geometry is available independently of the catalog response")
