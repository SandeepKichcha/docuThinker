// src/pages/PdfSummarizer.jsx
import React, { useState } from "react";
import "./Summarizer.css";

export default function PdfSummarizer() {
  const [file, setFile] = useState(null);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSummarize = async () => {
    if (!file) return;

    setLoading(true);
    setSummary("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      // TODO: replace with your backend API endpoint
      const response = await fetch("http://localhost:8000/summarize/pdf", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      setSummary(data.summary || "No summary generated.");
    } catch (err) {
      setSummary("Failed to summarize the PDF document.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="summarizer-container">
      <h2>PDF Document Summarization</h2>

      <p className="summarizer-desc">
        Upload a PDF document to extract and summarize its content.
      </p>

      <input
        type="file"
        accept="application/pdf"
        onChange={(e) => setFile(e.target.files[0])}
        className="summarizer-input"
      />

      <button
        className="summarize-btn"
        onClick={handleSummarize}
        disabled={loading}
      >
        {loading ? "Summarizing..." : "Summarize PDF"}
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
