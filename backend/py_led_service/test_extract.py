# test_extract.py
import requests
from newspaper import Article
import trafilatura
from bs4 import BeautifulSoup

url = "https://edition.cnn.com/2023/11/01/tech/ai-regulation-explainer/index.html"

print("=== newspaper3k ===")
try:
    a = Article(url)
    a.download()
    a.parse()
    print("title:", a.title)
    print("text length:", len(a.text))
    print(a.text[:1000])
except Exception as e:
    print("newspaper3k error:", e)

print("\n=== trafilatura (requests html) ===")
try:
    r = requests.get(url, timeout=15, headers={"User-Agent":"newsxtract/1.0"})
    r.raise_for_status()
    txt = trafilatura.extract(r.text, url=url)
    print("trafilatura length:", len(txt) if txt else 0)
    print((txt or "")[:1000])
except Exception as e:
    print("trafilatura error:", e)

print("\n=== DOM fallback (title + paragraphs) ===")
soup = BeautifulSoup(r.text, "html.parser")
title = soup.title.string if soup.title else ""
paras = " ".join([p.get_text(strip=True) for p in soup.find_all("p")])
print("title:", title)
print("first 1000 chars of paragraphs:", paras[:1000])
