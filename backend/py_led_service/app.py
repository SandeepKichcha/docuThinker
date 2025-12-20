# app.py - Summarizer with Playwright fallback (DistilBART)
# Recommended: increase summary length limits (chunk + final), remove deprecated generate flags.
import os
import logging
import re
from urllib.parse import urlparse
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import Optional, List
import requests
import trafilatura
from newspaper import Article
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
import torch
import math
from news import router as news_router



# Playwright (sync)
from playwright.sync_api import sync_playwright
from bs4 import BeautifulSoup

# -------------------------
# CORS
# -------------------------
from fastapi.middleware.cors import CORSMiddleware



# basic logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MODEL_NAME = os.getenv("LED_MODEL_DIR", "sshleifer/distilbart-cnn-12-6")
DEVICE = "cpu"

app = FastAPI(title="Summarizer with Playwright Fallback")
app.include_router(news_router)

# Enable CORS (allowing all origins for development; restrict in production)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],            # change to specific origins in production
    allow_credentials=True,
    allow_methods=["*"],            # allow OPTIONS preflight
    allow_headers=["*"],
)

# Load tokenizer + model
tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME, use_fast=True)
model = AutoModelForSeq2SeqLM.from_pretrained(MODEL_NAME).to(DEVICE)
model.eval()

class SummarizeRequest(BaseModel):
    url: Optional[str] = None
    text: Optional[str] = None
    # Allow larger input context by default so longer articles can be chunked
    max_input_tokens: int = 1536
    # Default output token budget increased so summaries are longer by default
    max_output_tokens: int = 600
    num_beams: int = 4


# -------------------------
# Playwright helper
# -------------------------
GOOGLE_NEWS_HOSTS = {"news.google.com", "www.news.google.com"}
GOOGLE_BLOCKED_HOST_SUBSTRS = (
    "news.google.com",
    "www.news.google.com",
    ".google.com",
    ".googleusercontent.com",
    "gstatic.com",
)


def _looks_like_google_news_redirect(url: str) -> bool:
    if not url:
        return False
    host = (urlparse(url).netloc or "").lower()
    if host in GOOGLE_NEWS_HOSTS:
        return True
    return ("news.google.com/rss/articles/" in url) or ("news.google.com/articles/" in url)


def _pick_first_external_url(html_or_text: str) -> str:
    """Best-effort: find a non-Google external URL embedded in HTML/text."""
    if not html_or_text:
        return ""

    # Collect candidate URLs (avoid greedy matching across HTML)
    candidates = re.findall(r"https?://[^\s\"\'<>]+", html_or_text)
    for candidate in candidates:
        try:
            host = (urlparse(candidate).netloc or "").lower()
        except Exception:
            continue

        # Skip Google-owned hosts / redirector pages
        if not host:
            continue
        if any(block in host for block in GOOGLE_BLOCKED_HOST_SUBSTRS):
            continue
        return candidate

    return ""


def _extract_publisher_url_with_playwright(url: str, timeout: int = 20000) -> str:
    """Open a Google News wrapper URL and try to pull out the real publisher URL from the DOM.

    Important: Google News pages can contain non-article links (e.g., e-paper/reader/subscription).
    We score and filter candidates to prefer real article URLs.
    """
    if not (url and (url.startswith("http://") or url.startswith("https://"))):
        return ""

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/120.0.0.0 Safari/537.36"
                ),
                locale="en-US",
            )
            page = context.new_page()
            page.set_default_navigation_timeout(timeout)

            try:
                page.goto(url, wait_until="domcontentloaded", timeout=timeout)
                # Let the Google News page render links
                page.wait_for_timeout(1500)

                # Grab and rank candidate links from DOM
                candidates = page.evaluate(
                    """() => {
                        const links = Array.from(document.querySelectorAll('a[href]'))
                          .map(a => a.href)
                          .filter(Boolean);

                        const unwrap = (href) => {
                          try {
                            const u = new URL(href);
                            if (u.hostname.endsWith('google.com') && (u.pathname === '/url' || u.pathname.startsWith('/url/'))) {
                              const inner = u.searchParams.get('url') || u.searchParams.get('q');
                              return inner || href;
                            }
                          } catch (e) {}
                          return href;
                        };

                        // Normalize + dedupe
                        const norm = (href) => {
                          const h = unwrap(href);
                          return typeof h === 'string' ? h.trim() : '';
                        };

                        const out = [];
                        const seen = new Set();
                        for (const href of links) {
                          const h = norm(href);
                          if (!h || seen.has(h)) continue;
                          seen.add(h);
                          out.push(h);
                        }
                        return out;
                    }"""
                )

                if candidates and isinstance(candidates, list):
                    best = ""
                    best_score = -10**9
                    for c in candidates:
                        if not isinstance(c, str):
                            continue
                        cand = c.strip()
                        if not cand.startswith("http"):
                            continue
                        low = cand.lower()

                        # Block Google-owned + obvious non-articles
                        if any(b in low for b in GOOGLE_BLOCKED_HOST_SUBSTRS):
                            continue
                        if "epaper." in low or "/epaper" in low or "reader?" in low:
                            continue
                        if any(x in low for x in ("/subscribe", "/subscription", "/login", "/signin", "paywall", "account")):
                            continue

                        score = 0
                        # Prefer URLs that look like articles
                        if "/article" in low or "/news/" in low or "/story" in low:
                            score += 6
                        if "utm_" in low:
                            score -= 1
                        # Prefer shorter query strings
                        score -= low.count("&")
                        # Prefer deeper paths (usually articles)
                        try:
                            parsed = urlparse(cand)
                            score += min(6, parsed.path.count("/"))
                        except Exception:
                            pass

                        if score > best_score:
                            best_score = score
                            best = cand

                    if best:
                        return best
            finally:
                browser.close()
    except Exception as e:
        logger.info("Playwright publisher URL resolve failed: %s", e)

    return ""


def resolve_url_for_extraction(url: str, headers: dict) -> str:
    """Follow redirects and attempt to resolve Google News wrapper URLs to publisher URL."""
    if not (url and (url.startswith("http://") or url.startswith("https://"))):
        return url

    # Google News wrappers are special: following redirects can land on gstatic assets.
    # Use Playwright to extract the publisher URL from the rendered page instead.
    if _looks_like_google_news_redirect(url):
        publisher = _extract_publisher_url_with_playwright(url)
        if publisher:
            return publisher
        return url

    try:
        r = requests.get(url, timeout=10, headers=headers, allow_redirects=True)
        final_url = r.url or url

        # Guard against resolving to Google-owned assets (not an article)
        host = (urlparse(final_url).netloc or "").lower()
        if any(block in host for block in GOOGLE_BLOCKED_HOST_SUBSTRS):
            return url

        # Google News RSS "articles/..." often needs a second step; try to locate the publisher link.
        if _looks_like_google_news_redirect(final_url) or _looks_like_google_news_redirect(url):
            candidate = _pick_first_external_url(r.text)
            if candidate:
                return candidate

        return final_url
    except Exception:
        return url


def fetch_with_playwright(url: str, timeout: int = 30000) -> str:
    """
    Use Playwright to render JS-heavy websites.
    Handles redirects, dynamic loading, and unstable DOM issues.
    """
    # Guard against invalid URLs
    if not (url and (url.startswith("http://") or url.startswith("https://"))):
        logger.info("Playwright skip: non-http URL provided: %s", url)
        return ""

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                user_agent=(
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/120.0.0.0 Safari/537.36"
                ),
                locale="en-US",
            )
            page = context.new_page()

            # Set navigation timeout
            page.set_default_navigation_timeout(timeout)

            try:
                # Navigate and wait for DOM to load
                page.goto(url, wait_until="domcontentloaded", timeout=timeout)

                # Give redirects + client-side rendering some time
                try:
                    page.wait_for_load_state("networkidle", timeout=5000)
                except Exception:
                    pass
                page.wait_for_timeout(1200)

                # Safely read content; if the page is still navigating, retry a few times
                html = ""
                for _ in range(4):
                    try:
                        html = page.content()
                        break
                    except Exception as e:
                        if "navigating" in str(e).lower():
                            page.wait_for_timeout(750)
                            continue
                        raise

                # Fallback: grab HTML via JS (works even when Playwright's page.content is flaky)
                if not html:
                    try:
                        html = page.evaluate("document.documentElement.outerHTML")
                    except Exception:
                        html = ""
            finally:
                browser.close()

            # ---------------------------
            # Content extraction logic
            # ---------------------------
            soup = BeautifulSoup(html, "html.parser")

            selectors = [
                "article",
                "div[class*='article']",
                "div[class*='content']",
                "main",
                "div[itemprop='articleBody']",
                "div[class*='story']",
                "div[class*='post']",
            ]

            parts = []
            for sel in selectors:
                for node in soup.select(sel):
                    t = node.get_text(separator="\n", strip=True)
                    if t and len(t) > 200:
                        parts.append(t)

            # Prefer the largest structured block
            if parts:
                return sorted(parts, key=lambda x: len(x), reverse=True)[0]

            # Fallback: collect paragraphs
            paras = [
                p.get_text(" ", strip=True)
                for p in soup.find_all("p")
                if len(p.get_text(strip=True)) > 20
            ]
            joined = "\n\n".join(paras)
            if len(joined) > 100:
                return joined

    except Exception as e:
        logger.exception("Playwright extraction failed: %s", e)

    return ""


# -------------------------
# Extraction pipeline
# -------------------------
def fetch_article_text(url: str) -> str:
    """
    Try multiple extraction strategies.
    Also handles simple local file extraction for textual files if a local path is provided.
    """
    # If it's a local file path (e.g. /mnt/data/...), try to read it (best-effort).
    if url and url.startswith("/") and os.path.exists(url):
        try:
            # Attempt to read as text (for .txt, .html). For PDFs/images, leave blank (no OCR here).
            lower = url.lower()
            if lower.endswith(".txt") or lower.endswith(".md") or lower.endswith(".html") or lower.endswith(".htm"):
                with open(url, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                if content and len(content.strip()) > 50:
                    logger.info("Extracted text from local file: %s", url)
                    # If HTML file, try trafilatura extraction for cleaner output
                    if lower.endswith((".html", ".htm")):
                        extracted = trafilatura.extract(content, url=url)
                        if extracted and len(extracted.strip()) > 50:
                            return extracted
                    return content
            # For PDF local files, we don't attempt extraction here (no PDF parser included).
        except Exception as e:
            logger.exception("Local file read failed: %s", e)
        # If local file but unreadable or binary, return empty string so caller can handle gracefully.
        return ""

    headers = {
        "User-Agent": "Mozilla/5.0 Chrome/120 Safari/537",
        "Accept-Language": "en-US,en;q=0.9",
    }

    # Resolve redirects / Google News wrappers early so all extractors benefit
    resolved_url = resolve_url_for_extraction(url, headers)
    if resolved_url and resolved_url != url:
        logger.info("Resolved URL: %s -> %s", url, resolved_url)
        url = resolved_url

    # 1) newspaper3k
    try:
        a = Article(url)
        a.download()
        a.parse()
        if a.text and len(a.text.strip()) > 150:
            logger.info("Extracted with newspaper3k")
            return a.text
    except Exception:
        pass

    # 2) trafilatura
    try:
        r = requests.get(url, timeout=13, headers=headers)
        r.raise_for_status()
        txt = trafilatura.extract(r.text, url=url)
        if txt and len(txt.strip()) > 150:
            logger.info("Extracted with trafilatura")
            return txt
    except Exception:
        pass

    # 3) BeautifulSoup <p>
    try:
        r2 = requests.get(url, timeout=13, headers=headers)
        r2.raise_for_status()
        soup = BeautifulSoup(r2.text, "html.parser")
        paras = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
        joined = "\n\n".join([p for p in paras if len(p) > 20])
        if len(joined) > 150:
            logger.info("Extracted with BeautifulSoup <p>")
            return joined
    except Exception:
        pass

    # 4) Playwright fallback (only for http(s) URLs)
    logger.info("Trying Playwright fallback...")
    pl = fetch_with_playwright(url)
    if pl and len(pl) > 150:
        logger.info("Extracted via Playwright")
        return pl

    return ""


# -------------------------
# Token chunker
# -------------------------
def chunk_text_by_tokens(tokenizer, text: str, max_tokens: int, stride: int = 200) -> List[str]:
    text = " ".join(text.split())
    ids = tokenizer.encode(text, add_special_tokens=False)

    if len(ids) <= max_tokens:
        return [text]

    chunks = []
    i = 0
    while i < len(ids):
        end = min(i + max_tokens, len(ids))
        chunk_ids = ids[i:end]
        chunk_text = tokenizer.decode(chunk_ids, skip_special_tokens=True)
        chunks.append(chunk_text)

        if end == len(ids):
            break
        i = end - stride
        if i < 0:
            i = 0
    return chunks


# -------------------------
# Chunk summarizer
# -------------------------
def summarize_chunk(model, tokenizer, chunk_text: str, device: str, max_output_tokens: int, num_beams: int, min_output_tokens: int = 50, length_penalty: float = 0.8):
    # Use tokenizer.model_max_length for truncation guard
    enc = tokenizer(chunk_text, truncation=True, max_length=tokenizer.model_max_length, return_tensors="pt")
    ids = enc["input_ids"].to(device)
    mask = enc["attention_mask"].to(device)

    with torch.no_grad():
        # Use min_length and length_penalty to encourage longer, multi-sentence outputs
        out_ids = model.generate(
            input_ids=ids,
            attention_mask=mask,
            max_length=max_output_tokens,
            min_length=min_output_tokens,
            num_beams=num_beams,
            length_penalty=length_penalty,
            no_repeat_ngram_size=3,
        )
    return tokenizer.decode(out_ids[0], skip_special_tokens=True, clean_up_tokenization_spaces=True)


# -------------------------
# Main summarize endpoint
# -------------------------
@app.post("/summarize/url")
def summarize(req: SummarizeRequest):
    if not req.text and not req.url:
        raise HTTPException(400, "Provide either 'url' or 'text'.")

    text = req.text if req.text else fetch_article_text(req.url)

    if not text:
        raise HTTPException(400, "Could not extract text from URL.")

    text = text.strip()
    logger.info("Extracted length: %d chars", len(text))

    # Determine tokenizer/model capacity safely
    model_max = getattr(tokenizer, "model_max_length", None)
    if not model_max or model_max <= 0:
        model_max = getattr(model.config, "max_position_embeddings", 1024)
    # leave a small margin
    safe_len = min(req.max_input_tokens, model_max - 2)

    # Choose chunk size: conservatively keep it <= model capacity
    chunk_tokens = max(256, min(safe_len, 1024))
    stride = min(200, max(64, chunk_tokens // 6))

    chunks = chunk_text_by_tokens(tokenizer, text, chunk_tokens, stride)

    logger.info("Summarize: input_chars=%d, chunks=%d, chunk_tokens=%d", len(text), len(chunks), chunk_tokens)

    summaries = []
    # For chunk summaries we cap each chunk output to a reasonable length.
    # Increase the cap so chunk-level summaries can be longer when requested.
    chunk_out_cap = 800  # cap per-chunk output tokens
    for idx, c in enumerate(chunks):
        try:
            chunk_max_out = min(req.max_output_tokens, chunk_out_cap)
            s = summarize_chunk(
                model, tokenizer, c, DEVICE,
                max_output_tokens=chunk_max_out,
                num_beams=req.num_beams
            )
        except Exception as e:
            logger.exception("Chunk summarization failed for chunk %d", idx)
            raise HTTPException(status_code=500, detail=f"Chunk summarization failed: {e}")
        if not s or len(s.strip()) == 0:
            s = c[:400] + ("..." if len(c) > 400 else "")
        summaries.append(s)

    # Final meta-summary: run an additional pass over the combined chunk summaries
    combined = "\n\n".join(summaries)
    try:
        # final_max: prefer longer summary (up to limit)
        final_max = min(max(req.max_output_tokens, 600), 1200)  # between 600..1200
        # set a reasonable min length so result contains multiple sentences/lines
        final_min = min(120, max(60, final_max // 6))
        final = summarize_chunk(
            model, tokenizer, combined, DEVICE,
            max_output_tokens=final_max,
            min_output_tokens=final_min,
            num_beams=max(2, req.num_beams),
            length_penalty=0.8,
        )
        if not final or len(final.strip()) == 0:
            final = combined if len(combined) < 4000 else combined[:3900] + "..."
    except Exception:
        logger.exception("Final summary generation failed")
        final = combined if len(combined) < 4000 else combined[:3900] + "..."

    return {
        "summary": final,
        "model": MODEL_NAME,
        "device": DEVICE,
        "input_chars": len(text),
        "chunk_count": len(chunks),
    }


# -------------------------
# Debug endpoint
# -------------------------
@app.post("/debug-extract")
def debug_extract(url: str):
    txt = fetch_article_text(url)
    return {
        "url": url,
        "len": len(txt),
        "preview": txt[:2000],
    }

# ----- Example usage (PowerShell / curl) -----
# Use a real HTTP article URL; e.g.:
# curl -X POST "http://127.0.0.1:8001/summarize" -H "Content-Type: application/json" \
#   -d '{"url":"https://www.reuters.com/world/us/biden-meets-economic-advisers-discuss-inflation-2023-11-01/","max_input_tokens":1024,"max_output_tokens":400}'
#
# If you want to test the local sandbox preview file path that you used earlier, use:
# "/mnt/data/Screenshot 2025-11-22 224644.png"
# Example (PowerShell):
# Invoke-RestMethod -Method POST "http://127.0.0.1:8001/debug-extract?url=/mnt/data/Screenshot%202025-11-22%20224644.png"
