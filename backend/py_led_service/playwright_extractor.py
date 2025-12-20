from playwright.sync_api import sync_playwright
import trafilatura
import time

def extract_with_playwright(url: str) -> str:
    """
    Fully render JS-heavy news pages, wait for content,
    then extract article text using trafilatura.
    """
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-sandbox"])
            page = browser.new_page()

            # Load page (40-second timeout)
            page.goto(url, timeout=40000)

            # Wait for article content if possible
            try:
                page.wait_for_selector("article", timeout=5000)
            except:
                # fallback wait — allow JS to load dynamic content
                page.wait_for_timeout(3000)

            # Get final rendered HTML
            html = page.content()
            browser.close()

        # Extract text
        txt = trafilatura.extract(html, url=url)

        # Avoid extracting error pages (like BBC 404)
        if txt and "404" in txt.lower() and "error" in txt.lower():
            return ""

        return txt or ""
    except Exception:
        return ""
