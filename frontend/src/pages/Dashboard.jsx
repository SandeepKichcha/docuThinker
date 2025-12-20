import React, { useState, useRef } from "react";
import "./Dashboard.css";

/**
 * Dashboard.jsx
 *
 * Replacements:
 * - Replaces mock alert fetch with real fetch() to local FastAPI summarizer
 * - Uses the sandbox preview path as the URL payload when requested
 * - Shows loading state, result bullets or paragraph, and errors
 *
 * NOTE: backend must be running with CORS enabled:
 *   http://127.0.0.1:8001/summarize
 */

const PREVIEW_IMAGE = "/mnt/data/Screenshot 2025-11-22 224644.png"; // sandbox path (sent as 'url' to backend)

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState("upload"); // 'upload' | 'url'
  const [urlValue, setUrlValue] = useState("");
  const [selectedFileName, setSelectedFileName] = useState(null);
  const [selectedFilePath, setSelectedFilePath] = useState(null); // optional path for local file
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { summary, bullets, model, ... }
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  // button mouse ripple vars (unchanged)
  function handleBtnMouseMove(e) {
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    btn.style.setProperty("--x", `${x}px`);
    btn.style.setProperty("--y", `${y}px`);
  }

  function onFilePicked(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    setSelectedFileName(f.name);
    // If you implement an upload endpoint, upload here and save returned server path.
    // For now we keep the file name and allow summarizing using PREVIEW_IMAGE.
    // Optionally store a local path (Windows) if user picked a file from their system:
    if (f.path) {
      setSelectedFilePath(f.path); // electron / certain envs may populate .path
    } else {
      setSelectedFilePath(null);
    }
    setResult(null);
    setError("");
  }

  function handleDrop(e) {
    e.preventDefault();
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    setSelectedFileName(f.name);
    if (f.path) setSelectedFilePath(f.path);
    setResult(null);
    setError("");
  }

  // --- New: call backend to fetch/extract text from URL (or local path) ---
  async function handleFetchUrl() {
    setResult(null);
    setError("");
    const urlToSend = urlValue && urlValue.trim().length > 0 ? urlValue.trim() : PREVIEW_IMAGE;
    setLoading(true);

    try {
      const body = {
        url: urlToSend,
        max_input_tokens: 1536,
        max_output_tokens: 600,
        num_beams: 1,
        output_format: "bullets",
        bullet_count: 5
      };

      const resp = await fetch("http://127.0.0.1:8001/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(text || `Server returned ${resp.status}`);
      }

      const data = await resp.json();
      setResult(data);
      setUrlValue(""); // clear input after fetch
    } catch (err) {
      console.error("Fetch error:", err);
      setError(typeof err === "string" ? err : (err.message || "Failed to fetch/extract"));
    } finally {
      setLoading(false);
    }
  }

  // --- New: summarize currently selected item (file or preview path) ---
  async function handleSummarize() {
    setResult(null);
    setError("");

    // Priority: if user selected a file & we have a path, try to use that path.
    // Otherwise use PREVIEW_IMAGE (sandbox uploaded file path) or urlValue if present
    let urlToSend = null;

    if (selectedFilePath) {
      urlToSend = selectedFilePath;
    } else if (selectedFileName) {
      // we don't have a real uploaded server path; use PREVIEW_IMAGE as you asked
      urlToSend = PREVIEW_IMAGE;
    } else if (activeTab === "url" && urlValue && urlValue.trim().length > 0) {
      urlToSend = urlValue.trim();
    } else {
      // no input chosen — default to PREVIEW_IMAGE (per your instruction to send that path)
      urlToSend = PREVIEW_IMAGE;
    }

    setLoading(true);

    try {
      const body = {
        url: urlToSend,
        max_input_tokens: 1536,
        max_output_tokens: 600,
        num_beams: 1,
        output_format: "bullets",
        bullet_count: 5
      };

      const resp = await fetch("http://127.0.0.1:8001/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(text || `Server returned ${resp.status}`);
      }

      const data = await resp.json();
      setResult(data);
    } catch (err) {
      console.error("Summarize error:", err);
      setError(err.message || "Summarization failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dash-screen">
      <div className="dash-inner">
        <h1 className="dash-heading">Enter an Article URL or Upload a File</h1>

        <div className="tabs-row" role="tablist" aria-label="input tabs">
          <button
            className={`tab ${activeTab === "upload" ? "active" : ""}`}
            onClick={() => setActiveTab("upload")}
          >
            Upload file
          </button>

          <button
            className={`tab ${activeTab === "url" ? "active" : ""}`}
            onClick={() => setActiveTab("url")}
          >
            Add URL
          </button>
        </div>

        {/* Central drop area */}
        <div
          className="drop-area"
          onDrop={handleDrop}
          onDragOver={(e) => e.preventDefault()}
          onClick={() => fileRef.current && fileRef.current.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx"
            style={{ display: "none" }}
            onChange={onFilePicked}
          />

          <div className="drop-inner">
            <div className="drop-title">Select or Drop a file</div>
            <div className="drop-sub">
              We support .pdf, .doc, .docx
              <br />
              files upto 25 MB
            </div>

            <div className="drop-preview">
              <img src={PREVIEW_IMAGE} alt="preview" />
            </div>

            {selectedFileName && <div className="selected-file">Selected: {selectedFileName}</div>}
          </div>
        </div>

        {/* URL input row (only visible when Add URL tab is active) */}
        {activeTab === "url" && (
          <div className="url-input-row">
            <input
              className="url-input"
              placeholder="Paste article or PDF URL..."
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
            />
            <button
              className="fetch-btn"
              onClick={handleFetchUrl}
              disabled={loading}
              title="Fetch/extract article text from the provided URL"
            >
              {loading ? "Working..." : "Fetch"}
            </button>
          </div>
        )}

        {/* Summarize CTA (centered) */}
        <div className="summarize-row">
          <button
            className="summarize-btn"
            onMouseMove={handleBtnMouseMove}
            onClick={handleSummarize}
            disabled={loading}
          >
            {loading ? <span className="spinner" aria-hidden="true" /> : "Summarize This"}
          </button>
        </div>

        {/* Result area */}
        <div className="result-area" style={{ marginTop: 20 }}>
          {error && <div className="error-alert">{error}</div>}

          {result && (
            <div className="result-card">
              <div className="model-meta">Model: {result.model} • device: {result.device}</div>

              {result.bullets && result.bullets.length > 0 ? (
                <div className="bullets">
                  <h3>Key points</h3>
                  <ul>
                    {result.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="paragraph">
                  <h3>Summary</h3>
                  <p>{result.summary}</p>
                </div>
              )}

              <div className="meta">
                Input chars: {result.input_chars ?? "unknown"} • chunks: {result.chunk_count ?? "1"}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
