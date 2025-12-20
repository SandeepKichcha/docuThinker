import React, { useState } from "react";
import "./Summarizer.css";

export default function Summarizer() {
  const [url, setUrl] = useState("");
  const [bullets, setBullets] = useState([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [numBeams, setNumBeams] = useState(1);
  const [maxInput, setMaxInput] = useState(1024);
  const [maxOutput, setMaxOutput] = useState(400);

  async function handleSummarize(e) {
    e.preventDefault();
    setError("");
    setBullets([]);
    setSummary("");
    if (!url || url.trim().length === 0) {
      setError("Please enter an article URL.");
      return;
    }

    setLoading(true);
    try {
      const body = {
        url: url.trim(),
        max_input_tokens: Number(maxInput),
        max_output_tokens: Number(maxOutput),
        num_beams: Number(numBeams),
        output_format: "bullets",
        bullet_count: 5
      };

      const resp = await fetch("http://127.0.0.1:8001/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      if (!resp.ok) {
        const text = await resp.text();
        let msg = `Server error ${resp.status}`;
        try {
          const j = JSON.parse(text);
          if (j.detail) msg = j.detail;
        } catch {}
        throw new Error(msg);
      }

      const data = await resp.json();
      if (data.bullets && Array.isArray(data.bullets) && data.bullets.length > 0) {
        setBullets(data.bullets);
      } else if (data.summary) {
        setSummary(data.summary);
      } else {
        setError("No summary returned from server.");
      }
    } catch (err) {
      setError(err.message || "Request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="summarizer-container">
      <h2 className="summarizer-title">Summarize an Article</h2>

      {error && <div className="error-alert" role="alert">{error}</div>}

      <form onSubmit={handleSummarize} className="summarizer-form">
        <input
          type="text"
          placeholder="Paste article URL here..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="url-input"
        />

        <div className="controls">
          <label className="control-item">
            Beams
            <select value={numBeams} onChange={(e) => setNumBeams(Number(e.target.value))}>
              <option value={1}>1 (fast)</option>
              <option value={2}>2 (quality)</option>
            </select>
          </label>

          <label className="control-item">
            Max input tokens
            <input
              type="number"
              value={maxInput}
              onChange={(e) => setMaxInput(Number(e.target.value))}
                min={128}
                max={4096}
              step={64}
            />
          </label>

          <label className="control-item">
            Max output tokens
            <input
              type="number"
              value={maxOutput}
              onChange={(e) => setMaxOutput(Number(e.target.value))}
              min={32}
                max={1200}
              step={8}
            />
          </label>
        </div>

        <button type="submit" className="summarize-btn" disabled={loading}>
          {loading ? <span className="spinner" aria-hidden="true" /> : "Summarize This"}
        </button>
      </form>

      <div className="result">
        {bullets && bullets.length > 0 && (
          <div className="bullets">
            <h3>Key points</h3>
            <ul>
              {bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            <div className="model-meta">Model: { /* optionally show model info returned by backend */ }</div>
          </div>
        )}

        {(!bullets || bullets.length === 0) && summary && (
          <div className="paragraph">
            <h3>Summary</h3>
            <p>{summary}</p>
          </div>
        )}
      </div>
    </div>
  );
}
