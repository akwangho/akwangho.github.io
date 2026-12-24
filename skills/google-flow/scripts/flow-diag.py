"""Diagnostic: check whether Flow loads in headless mode with the saved profile.

Uses the same launch settings as flow_provider.browser, read-only checks only.
Usage: flow-diag.py [--lang=en-US] [--dump]
"""
import asyncio
import sys
from playwright.async_api import async_playwright

import os
PROFILE = os.path.expanduser("~/.google-flow-skill/session/flowbot-profile")

ARGS = [
    "--disable-blink-features=AutomationControlled",
    "--disable-gpu",
    "--disable-software-rasterizer",
    "--safebrowsing-disable-download-protection",
]
for a in sys.argv[1:]:
    if a.startswith("--lang="):
        ARGS.append(a)
DUMP = "--dump" in sys.argv


async def main():
    async with async_playwright() as p:
        # Persistent context matches the runtime's launch settings exactly.
        ctx = await p.chromium.launch_persistent_context(
            user_data_dir=PROFILE,
            headless=True,
            channel="chrome",
            args=ARGS,
            viewport={"width": 1280, "height": 900},
            accept_downloads=True,
        )
        page = ctx.pages[0] if ctx.pages else await ctx.new_page()
        await page.goto("https://flow.google.com", wait_until="domcontentloaded", timeout=60000)
        await page.wait_for_timeout(8000)
        print("URL:", page.url)
        print("TITLE:", await page.title())
        for sel in [
            "flow-base-prompt-box",
            "flow-user-tier-chip",
            'div[aria-label*="Detalles de la cuenta"]',
            "flow-credit-banner",
            'button:has-text("New project")',
            'button:has-text("Proyecto nuevo")',
        ]:
            try:
                n = await page.locator(sel).count()
            except Exception as e:
                n = f"err: {e}"
            print(f"COUNT {sel!r}: {n}")
        # Any visible body text snippet (first 400 chars) to see what page state we're in
        try:
            body = (await page.locator("body").inner_text())[:400].replace("\n", " | ")
            print("BODY:", body)
        except Exception as e:
            print("BODY err:", e)
        if DUMP:
            # Dump interactive elements so we can map locale-specific labels.
            js = """() => {
              const out = [];
              for (const e of document.querySelectorAll('button, [role="button"], a, [role="menuitem"], flow-user-tier-chip, [aria-label]')) {
                const label = e.getAttribute('aria-label') || (e.innerText || '').trim().slice(0, 60);
                if (label) out.push(e.tagName.toLowerCase() + ' :: ' + label.replace(/\\n/g, ' '));
              }
              return [...new Set(out)].slice(0, 120);
            }"""
            try:
                for line in await page.evaluate(js):
                    print("EL:", line)
            except Exception as e:
                print("DUMP err:", e)
        await ctx.close()


asyncio.run(main())