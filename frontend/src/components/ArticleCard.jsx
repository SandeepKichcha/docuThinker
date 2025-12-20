import React from "react";
import "./ArticleCard.css";

export default function ArticleCard({ article, onCopy }) {
  return (
    <div className="article-card">
      <div className="article-content">
        <span className="article-source">{article.source}</span>

        <h3 className="article-title">{article.title}</h3>

        <span className="article-time">{article.published_at}</span>
      </div>

      <div className="article-actions">
        {article.image && (
          <img
            src={article.image}
            alt="news thumbnail"
            className="article-thumb"
          />
        )}

        {/* Copy icon */}
        <button
          className="copy-btn"
          title="Copy article URL"
          onClick={() => onCopy(article.url)}
        >
          📋
        </button>
      </div>
    </div>
  );
}
