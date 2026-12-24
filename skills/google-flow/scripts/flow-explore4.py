"""Explore4: open the ratio dropdown and the model dropdown inside the
settings panel; dump their option items. No generation.
"""
import asyncio
from playwright.async_api import async_playwright

import os
PROFILE = os.path.expanduser("~/.google-flow-skill/session/flowbot-profile")
ARGS = [
    "--disable-blink-features=AutomationControlled",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--safebrowsing-disable-download-protection",
]

ITEMS_JS = """() => {
  const out = [];
  for (const e of document.querySelectorAll('[role="menuitem"], [role="radio"], [role="option"], mat-option')) {
    const rect = e.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    out.push(e.tagName.toLowerCase() + '[' + (e.getAttribute('role') || '?') + '] :: ' +
      (e.innerText || '').trim().replace(/\\n/g, ' | ').slice(0, 80) +
      ' || aria=' + JSON.stringify(e.getAttribute('aria-label')) +
      ' || checked=' + JSON.stringify(e.getAttribute('aria-checked')));
  }
  return [...new Set(out)];
}"""


async def dump_items(page, title):
    print(f"\n===== {title} =====")
    try:
        for line in await page.evaluate(ITEMS_JS):
            print("IT:", line)
    except Exception as e:
        print("err:", e)


async def main():
    async with async_playwright() as p:
        ctx = await p.chromium.launch_persistent_context(
            user_data_dir=PROFILE, headless=True, channel="chrome",
            args=ARGS, viewport={"width": 1280, "height": 900},
            accept_downloads=True,
        )
        page = ctx.pages[0] if ctx.pages else await ctx.new_page()
        await page.goto("https://flow.google.com", wait_until="domcontentloaded", timeout=60000)
        await page.wait_for_timeout(5000)
        try:
            b = page.locator('button:has-text("Skip")')
            if await b.count() and await b.first.is_visible():
                await b.first.click()
                await page.wait_for_timeout(800)
        except Exception:
            pass

        tab = page.locator('button[role="tab"]:has-text("專案")')
        await tab.first.click()
        await page.wait_for_timeout(2000)
        await page.locator('a[href*="/project/"]').first.click()
        await page.wait_for_url("**/project/**", timeout=20000)
        await page.wait_for_selector("flow-base-prompt-box", timeout=25000)
        await page.wait_for_timeout(3000)
        try:
            await page.keyboard.press("Escape")
            await page.wait_for_timeout(500)
        except Exception:
            pass

        # Open the settings panel via the prompt-bar button whose aria-label
        # contains 設定 (the only one inside the prompt box).
        cfg = page.locator('flow-base-prompt-box button[aria-label*="設定"]')
        await cfg.first.click(force=True)
        await page.wait_for_timeout(1500)

        # Ratio dropdown
        ratio_btn = page.locator('button[aria-label*="顯示比例"]')
        print("ratio dropdown buttons:", await ratio_btn.count())
        if await ratio_btn.count():
            await ratio_btn.first.click(force=True)
            await page.wait_for_timeout(1200)
            await dump_items(page, "RATIO DROPDOWN OPEN")
            await page.keyboard.press("Escape")
            await page.wait_for_timeout(800)

        # Model dropdown
        model_btn = page.locator('button[aria-label*="選取模型系列"]')
        print("model dropdown buttons:", await model_btn.count())
        if await model_btn.count():
            await model_btn.first.click(force=True)
            await page.wait_for_timeout(1500)
            await dump_items(page, "MODEL MENU OPEN")
            await page.keyboard.press("Escape")
            await page.wait_for_timeout(600)

        # Also check the account menu for the credit text (zh-TW wording)
        chip = page.locator('div[role="button"][aria-label*="帳戶詳細資料"]')
        print("\naccount chip count:", await chip.count())
        if await chip.count():
            await chip.first.click(force=True)
            await page.wait_for_timeout(2000)
            try:
                texts = await page.evaluate("""() => {
                  const out = [];
                  for (const e of document.querySelectorAll('*')) {
                    const t = (e.innerText || '').trim();
                    if (!t || t.length > 90) continue;
                    if (/點|积分|積數|credit/i.test(t) && e.children.length <= 3) out.push(t);
                  }
                  return [...new Set(out)].slice(0, 20);
                }""")
                for t in texts:
                    print("ACCT:", t.replace("\n", " | "))
            except Exception as e:
                print("acct err:", e)
        await ctx.close()


asyncio.run(main())