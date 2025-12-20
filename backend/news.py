import feedparser
import urllib.parse
from fastapi import APIRouter

router = APIRouter()

GOOGLE_NEWS_RSS = "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en"


def extract_real_url(google_url: str) -> str:
    """
    Google News RSS provides redirect URLs.
    This function extracts the original publisher URL if present.
    """
    try:
        parsed = urllib.parse.urlparse(google_url)
        qs = urllib.parse.parse_qs(parsed.query)
        if "url" in qs:
            return qs["url"][0]
    except Exception:
        pass

    return google_url  # fallback


@router.get("/news/latest")
def get_latest_news():
    feed = feedparser.parse(GOOGLE_NEWS_RSS)

    articles = []

    for idx, entry in enumerate(feed.entries[:20]):
        real_url = extract_real_url(entry.link)

        articles.append({
            "id": f"google-{idx}",
            "source": entry.source.title if "source" in entry else "Google News",
            "title": entry.title,
            "url": real_url,  # ✅ FIXED: real article URL
            "image": None,    # optional (can enrich later)
            "published_at": entry.published if "published" in entry else None
        })

    return {"articles": articles}
