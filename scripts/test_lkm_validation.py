"""Validate user-entered percentages in the public LKM calculator."""
import os
import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip("/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("PTM_CHROMIUM"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/") else route.abort())
    assert page.goto(base + "/kalkulyatory.html", wait_until="load").ok

    page.locator("#pr_dft").fill("120")
    page.locator("#pr_vs").fill("55")
    page.locator("#pr_rho").fill("1.4")
    page.locator("#pr_loss").fill("30")
    expect(page.locator("#pr_out")).to_contain_text("0.436")

    page.locator("#pr_loss").fill("-20")
    expect(page.locator("#pr_loss")).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_loss_error")).to_contain_text("от 0 до 99")
    expect(page.locator("#pr_out")).to_contain_text("—")

    page.locator("#pr_loss").fill("0")
    expect(page.locator("#pr_loss")).not_to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_out")).to_contain_text("0.305")
    page.locator("#pr_loss").fill("99")
    expect(page.locator("#pr_out")).not_to_contain_text("—")
    page.locator("#pr_loss").fill("100")
    expect(page.locator("#pr_loss")).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_out")).to_contain_text("—")

    page.locator("#pr_loss").fill("30")
    page.locator("#pr_vs").fill("120")
    expect(page.locator("#pr_vs")).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_vs_error")).to_contain_text("от 0,1 до 100")
    expect(page.locator("#pr_out")).to_contain_text("—")
    page.locator("#pr_vs").fill("100")
    expect(page.locator("#pr_vs")).not_to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_out")).not_to_contain_text("—")
    page.locator("#pr_vs").fill("0.1")
    expect(page.locator("#pr_out")).not_to_contain_text("—")
    page.locator("#pr_vs").fill("0.09")
    expect(page.locator("#pr_vs")).to_have_attribute("aria-invalid", "true")
    expect(page.locator("#pr_out")).to_contain_text("—")
    browser.close()
print("LKM percentage bounds, invalid-state messaging, recovery and valid calculations passed.")
