"""Explore3: exact aria-labels in the prompt bar, model menu items, ratio
picker, tile download menu. Navigation + one harmless download of an existing
image. No generation.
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

ARIA_JS = """(scopeSel) => {
  const out = [];
  const root = scopeSel ? document.querySelector(scopeSel) : document;
  if (!root) return ['NO ROOT'];
  const els = root.querySelectorAll('button, [role="menuitem"], [role="radio"], [aria-label]');
  for (const e of els) {
    const aria = e.getAttribute('aria-label');
    const text = (e.innerText || '').trim().replace(/\\n/g, ' | ').slice(0, 60);
    if (!aria && !text) continue;
    const rect = e.getBoundingClientRect();
    const vis = rect.width > 0 && rect.height > 0;
    out.push((vis ? 'V' : 'H') + ' ' + e.tagName.toLowerCase() +
      (e.getAttribute('role') ? '[' + e.getAttribute('role') + ']' : '') +
      ' aria=' + JSON.stringify(aria) + ' text=' + JSON.stringify(text));
  }
  return [...new Set(out)].slice(0, 100);
}"""


async def dump(page, title, scope=None):
    print(f"\n===== {title} =====")
    try:
        for line in await page.evaluate(ARIA_JS, scope):
            print("EL:", line)
    except Exception as e:
        print("dump err:", e)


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

        await dump(page, "PROMPT BAR (aria + text)", "flow-base-prompt-box")

        # Cost label in current state
        try:
            cost = page.locator("flow-credit-cost-label")
            print("\ncost label count:", await cost.count(),
                  "text:", (await cost.first.inner_text()) if await cost.count() else "-")
        except Exception as e:
            print("cost label err:", e)

        # Open settings panel
        cfg = page.locator('flow-base-prompt-box button[aria-label="設定"]')
        print("\nexact 設定 button count:", await cfg.count())
        if not await cfg.count():
            cfg = page.locator('flow-base-prompt-box button[aria-label*="設定"]')
            print("fallback 設定* count:", await cfg.count())
        if await cfg.count():
            await cfg.first.click(force=True)
            await page.wait_for_timeout(1500)
            await dump(page, "SETTINGS PANEL", None)

            # Ratio button: click 顯示比例 and see what opens
            ratio = page.locator('button:has-text("顯示比例")')
            print("\nratio button count:", await ratio.count())
            if await ratio.count():
                await ratio.first.click(force=True)
                await page.wait_for_timeout(1200)
                await dump(page, "RATIO PICKER OPEN", None)
                await page.keyboard.press("Escape")
                await page.wait_for_timeout(800)

            # Model menu
            model_btn = page.locator('button:has-text("選取模型系列")')
            print("\nmodel button count:", await model_btn.count())
            if await model_btn.count():
                await model_btn.first.click(force=True)
                await page.wait_for_timeout(1500)
                items = page.locator('[role="menuitem"]')
                n = await items.count()
                print("menuitem count:", n)
                for i in range(n):
                    t = (await items.nth(i).inner_text()).replace("\n", " | ")
                    print(f"MODEL[{i}]:", t[:100])
                await page.keyboard.press("Escape")
                await page.wait_for_timeout(600)
            await page.keyboard.press("Escape")
            await page.wait_for_timeout(600)

        # Tile hotbar: hover first image tile, dump its buttons
        tile = page.locator("flow-tile-container").first
        await tile.hover(force=True)
        await page.wait_for_timeout(1500)
        await dump(page, "TILE HOTBAR (hover)", "flow-tile-container")
        # Try the download button to see what happens (menu or direct download)
        dl = tile.locator('button:has-text("下載")')
        print("\ntile 下載 button count:", await dl.count())
        if await dl.count():
            try:
                async with page.expect_download(timeout=15000) as info:
                    await dl.first.click(force=True)
                    await page.wait_for_timeout(2000)
                    # maybe a resolution submenu appears
                    mi = page.locator('[role="menuitem"]')
                    if await mi.count():
                        for i in range(await mi.count()):
                            print("DL-MENU:", (await mi.nth(i).inner_text()).replace("\n", " | ")[:80])
                        await mi.first.click()
                d = await info.value
                print("DOWNLOAD OK:", d.suggested_filename)
            except Exception as e:
                print("download probe err:", str(e)[:200])
                # dump any open menu
                await dump(page, "AFTER DL CLICK", None)
        await ctx.close()


asyncio.run(main())