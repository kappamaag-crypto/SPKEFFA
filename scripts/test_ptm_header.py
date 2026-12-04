"""Verify shared navigation while keeping the standalone PTM width unchanged."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    for width in (320, 390, 667, 768, 900, 901, 980, 981, 1024, 1199, 1200, 1440):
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
            if width <= 980:
                menu = head.get_by_role("button", name="Меню")
                expect(menu).to_have_attribute("aria-expanded", "false")
                menu.click()
                expect(menu).to_have_attribute("aria-expanded", "true")
                expect(head.get_by_role("link", name="Калькуляторы")).to_be_visible()
                order = head.locator("nav.nav").evaluate("""nav => {
                    const links = [...nav.querySelectorAll('a')];
                    const names = links => links.map(a => a.textContent.trim());
                    const visual = [...links].sort((a,b) => {
                        const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
                        return Math.abs(x.top-y.top) > 2 ? x.top-y.top : x.left-y.left;
                    });
                    return {dom:names(links), visual:names(visual), positiveTabindex:links.some(a => a.tabIndex > 0)};
                }""")
                assert order["dom"] == order["visual"] and not order["positiveTabindex"], (width, order)
                menu.click()
                expect(menu).to_have_attribute("aria-expanded", "false")
        site, ptm = headers
        assert site == ptm, (width, headers)
        assert ptm["layout"][0][2] == min(width, 1300), (width, ptm)
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        assert page.locator(".header-contacts").evaluate("(el) => el.getBoundingClientRect().right <= innerWidth")
        if width <= 980:
            page.get_by_role("banner").get_by_role("button", name="Меню").click()
        page.get_by_role("banner").get_by_role("link", name="Калькуляторы").click()
        page.wait_for_url("**/kalkulyatory.html")
        assert not errors, (errors, width)
    page = browser.new_page(viewport={"width": 667, "height": 375})
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    for path in ("/", "/ptm/"):
        assert page.goto(base + path, wait_until="load").ok
        header = page.get_by_role("banner")
        menu = header.get_by_role("button", name="Меню")
        menu.focus()
        page.keyboard.press("Escape")
        menu.click()
        expect(menu).to_have_attribute("aria-expanded", "true")
        nav = header.get_by_role("navigation", name="Основная навигация")
        order = nav.evaluate("""nav => {
            const links=[...nav.querySelectorAll('a')];
            const names=items => items.map(a => a.textContent.trim());
            const visual=[...links].sort((a,b) => {
                const x=a.getBoundingClientRect(), y=b.getBoundingClientRect();
                return Math.abs(x.top-y.top) > 2 ? x.top-y.top : x.left-y.left;
            });
            return {dom:names(links), visual:names(visual), positiveTabindex:links.some(a => a.tabIndex > 0)};
        }""")
        assert order["dom"] == order["visual"] and not order["positiveTabindex"], (path, order)
        assert nav.evaluate("el => el.scrollHeight > el.clientHeight"), (path, "menu is not scrollable")
        last_link = nav.get_by_role("link", name="Контакты")
        last_link.scroll_into_view_if_needed()
        expect(last_link).to_be_in_viewport()
        last_link.focus()
        page.keyboard.press("Escape")
        expect(menu).to_have_attribute("aria-expanded", "false")
        expect(menu).to_be_focused()
    page.close()

    no_js = browser.new_page(viewport={"width": 320, "height": 667}, java_script_enabled=False)
    no_js.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    assert no_js.goto(base + "/", wait_until="load").ok
    no_js_nav = no_js.get_by_role("navigation", name="Основная навигация")
    expect(no_js_nav.get_by_role("link", name="АКЗ Blank")).to_be_visible()
    expect(no_js_nav.get_by_role("link", name="Контакты")).to_be_visible()
    assert no_js.evaluate("document.documentElement.scrollWidth === innerWidth")
    no_js.close()

    for path, target in (("/#about", "#about"), ("/#contacts", "#contacts"),
                         ("/kalkulyatory.html#ptm-mini", "#ptm-mini")):
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
        assert page.goto(base + path, wait_until="load").ok, path
        pos = page.evaluate("target => ({top:document.querySelector(target).getBoundingClientRect().top, header:document.querySelector('.header').getBoundingClientRect().bottom})", target)
        assert pos["top"] >= pos["header"] - 1, (path, pos)
        page.close()
    browser.close()
print("Shared navigation matches on the main and PTM pages at twelve widths.")
