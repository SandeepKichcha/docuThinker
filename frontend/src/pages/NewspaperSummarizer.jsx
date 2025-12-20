// src/pages/NewspaperSummarizer.jsx
import React, { useState } from "react";
import "./Summarizer.css";

export default function NewspaperSummarizer() {
  const [files, setFiles] = useState([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSummarize = async () => {
    if (files.length === 0) return;

    setLoading(true);
    setSummary("");

    const formData = new FormData();
    files.forEach((file) => {
      formData.append("files", file);
    });

    try {
      // TODO: replace with your backend API endpoint
      const response = await fetch("http://localhost:8000/summarize/newspaper", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setSummary(data.summary || "No summary generated.");
    } catch (err) {
      setSummary("Failed to summarize the newspaper files.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="summarizer-container">
      <h2>Newspaper (E-Paper) Summarization</h2>

      <p className="summarizer-desc">
        Upload one or more newspaper PDF files to generate a consolidated summary.
      </p>

      <input
        type="file"
        accept="application/pdf"
        multiple
        onChange={(e) => setFiles(Array.from(e.target.files))}
        className="summarizer-input"
      />

      <button
        className="summarize-btn"
        onClick={handleSummarize}
        disabled={loading}
      >
        {loading ? "Summarizing..." : "Summarize Newspaper"}
      </button>

      {summary && (
        <div className="summary-output">
          <h3>Summary</h3>
          <p>{summary}</p>
        </div>
      )}
    </div>
  );
}
