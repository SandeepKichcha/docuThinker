// src/pages/ArticleSummarizer.jsx
import React, { useState, useEffect } from "react";
import "./Summarizer.css";
import ArticleCard from "../components/ArticleCard";


export default function ArticleSummarizer() {
  const [url, setUrl] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);

  // ✅ state to store news articles
  const [articles, setArticles] = useState([]);
  const [articlesPage, setArticlesPage] = useState(0);
  const pageSize = 2;

  // Handles copy icon click from ArticleCard
  const handleCopyUrl = (articleUrl) => {
    navigator.clipboard.writeText(articleUrl);
    setUrl(articleUrl);
  };


  // ✅ STEP 1: fetch news when page loads
  useEffect(() => {
    const fetchNews = async () => {
      try {
        const response = await fetch("http://localhost:8000/news/latest");
        const data = await response.json();

        // store articles in state
        setArticles(data.articles || []);
        setArticlesPage(0);

        // temporary verification
        console.log("Fetched articles:", data.articles);
      } catch (error) {
        console.error("Failed to fetch news:", error);
      }
    };

    fetchNews();
  }, []);

  const handleSummarize = async () => {
    if (!url.trim()) return;

    setLoading(true);
    setSummary("");

    try {
      const response = await fetch("http://localhost:8000/summarize/url", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url }),
      });

      const data = await response.json();
      setSummary(data.summary || "No summary generated.");
    } catch (err) {
      setSummary("Failed to summarize the article.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="summarizer-container article-summarizer-page">
      <div className="summarizer-header">
        <h2>News Article Summarization</h2>
        <p className="summarizer-desc">
          Paste a news article URL below to generate a concise summary.
        </p>
      </div>

      {/* Articles section (separate div) */}
      <div className="articles-section">
        <div className="articles-list">
          {articles.length === 0 ? (
            <p className="articles-empty">Loading articles…</p>
          ) : (
            articles
              .slice(articlesPage * pageSize, articlesPage * pageSize + pageSize)
              .map((article) => (
                <ArticleCard key={article.id} article={article} onCopy={handleCopyUrl} />
              ))
          )}
        </div>

        {articles.length > pageSize && (
          <div className="articles-pager">
            <button
              type="button"
              className="pager-btn"
              onClick={() => setArticlesPage((p) => Math.max(0, p - 1))}
              disabled={articlesPage === 0}
            >
              Prev
            </button>

            <span className="pager-meta">
              Page {articlesPage + 1} of {Math.ceil(articles.length / pageSize)}
            </span>

            <button
              type="button"
              className="pager-btn"
              onClick={() =>
                setArticlesPage((p) =>
                  Math.min(Math.ceil(articles.length / pageSize) - 1, p + 1)
                )
              }
              disabled={(articlesPage + 1) * pageSize >= articles.length}
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* URL + button section (separate div) */}
      <div className="url-section">
        <input
          type="text"
          placeholder="https://example.com/news-article"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="summarizer-input"
        />

        <button
          className="summarize-btn"
          onClick={handleSummarize}
          disabled={loading}
        >
          {loading ? "Summarizing..." : "Summarize Article"}
        </button>
      </div>

      {summary && (
        <div className="summary-output">
          <h3>Summary</h3>
          <p>{summary}</p>
        </div>
      )}
    </div>
  );
}
