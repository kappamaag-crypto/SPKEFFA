"""Verify shared navigation while keeping the standalone PTM width unchanged."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 768, 1024, 1199, 1200, 1440):
        page = browser.new_page(viewport={"width": width, "height": 900}, has_touch=width <= 900)
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        headers = []
        for path in ("/", "/ptm/"):
            assert page.goto(base + path, wait_until="networkidle").ok
            head = page.get_by_role("banner")
            expect(head.locator(".logo-img")).to_have_attribute("src", "/img/logo-spk-effa-mark.svg")
            headers.append(head.evaluate("""head => {
                const selectors = ['.header-inner', '.logo-img', '.logo-text', '.nav a',
                    '.nav-toggle', '.header-contacts', '.msg-btn', '.header-phone'];
                return {height:head.offsetHeight, background:getComputedStyle(head).backgroundColor,
                    links: [...head.querySelectorAll('a')].map(a=>a.getAttribute('href')),
                    layout:selectors.map(s => {const e=head.querySelector(s), r=e.getBoundingClientRect(),
                        c=getComputedStyle(e); return [r.x,r.y,r.width,r.height,c.fontSize,c.color,c.display];})};
            }"""))
            if width <= 900:
                menu = head.get_by_role("button", name="Меню")
                expect(menu).to_have_attribute("aria-expanded", "false")
                menu.click()
                expect(menu).to_have_attribute("aria-expanded", "true")
                expect(head.get_by_role("link", name="Калькуляторы")).to_be_visible()
                menu.click()
                expect(menu).to_have_attribute("aria-expanded", "false")
        site, ptm = headers
        assert ptm["layout"][0][2] == min(width, 1140), (width, ptm)
        if width < 1200:
            assert site == ptm, (width, headers)
        else:
            assert site["layout"][0][2] == min(width, 1320), (width, site)
            for key in ("height", "background", "links"):
                assert site[key] == ptm[key], (width, key, headers)
            # Width moves the brand and contact groups apart on the main site,
            # without changing their vertical layout, colors, or typography.
            assert [row[1:] for row in site["layout"][1:]] == [
                row[1:] for row in ptm["layout"][1:]
            ], (width, headers)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert page.locator(".header-contacts").evaluate("(el) => el.getBoundingClientRect().right <= innerWidth")
        if width <= 900:
            page.get_by_role("banner").get_by_role("button", name="Меню").click()
        page.get_by_role("banner").get_by_role("link", name="Калькуляторы").click()
        page.wait_for_url("**/kalkulyatory.html")
        assert not errors, (errors, width)
print("Shared navigation works at seven widths; standalone PTM retains its 1140 px cap.")
