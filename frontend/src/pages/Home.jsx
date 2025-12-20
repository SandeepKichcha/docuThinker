// src/pages/Home.jsx
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Home.css";

export default function Home({ user }) {
  const navigate = useNavigate();

  const handleStart = () => {
    if (user) navigate("/dashboard");
    else navigate("/auth?mode=signin");
  };

  // DATE TIME
  const [dateTime, setDateTime] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();

      const weekday = now.toLocaleDateString(undefined, { weekday: "long" });
      const date = now.toLocaleDateString(undefined, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

      setDateTime(`${weekday}, ${date} `);
    };

    update();
    const timer = setInterval(update, 1000 * 30);
    return () => clearInterval(timer);
  }, []);

  // TYPEWRITER EFFECT
  const words = ["Feature", "Articles", "Reports"];
  const typingSpeed = 120;
  const deletingSpeed = 70;
  const pauseTime = 900;

  const [text, setText] = useState("");
  const [wordIndex, setWordIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const currentWord = words[wordIndex];
    let timeout;

    if (!isDeleting && text === currentWord) {
      timeout = setTimeout(() => setIsDeleting(true), pauseTime);
    } else if (isDeleting && text === "") {
      timeout = setTimeout(() => {
        setIsDeleting(false);
        setWordIndex((prev) => (prev + 1) % words.length);
      }, 300);
    } else {
      timeout = setTimeout(() => {
        setText((prev) =>
          isDeleting
            ? currentWord.slice(0, prev.length - 1)
            : currentWord.slice(0, prev.length + 1)
        );
      }, isDeleting ? deletingSpeed : typingSpeed);
    }

    return () => clearTimeout(timeout);
  }, [text, isDeleting, wordIndex]);

  return (
    <main className="home-container">
      
      {/* HERO SECTION */}
      <section className="hero hero-centered">
        <h1 className="hero-title">
          Summarize any <span style={{ color: "#ffffffc8" }}> News </span>{" "}
          <span className="typewriter-rotate">{text}</span>
          <br />
          <span className="hero-sub">in One Click</span>
        </h1>

        <p className="hero-desc">
          Extract and summarize content from any news article URL or PDF document.
          <br />
          Get the key points instantly with AI-powered text summarization.
        </p>
      </section>

      <br />

      {/* FEATURES SECTION */}
      <section className="features features-shifted">

        <div
          className="feature-card"
          onClick={() => navigate("/summarize/article")}
        >
          <div className="feature-icon">📰</div>
          <h3 className="feature-title">News Articles</h3>
          <p className="feature-desc">
            Paste any article URL and get an instant summary
          </p>
        </div>

        <div
          className="feature-card"
          onClick={() => navigate("/summarize/pdf")}
        >
          <div className="feature-icon">📄</div>
          <h3 className="feature-title">PDF Documents</h3>
          <p className="feature-desc">
            Upload PDFs and extract key information
          </p>
        </div>

        <div
          className="feature-card"
          onClick={() => navigate("/summarize/newspaper")}
        >
          <div className="feature-icon">📄</div>
          <h3 className="feature-title">Newspaper</h3>
          <p className="feature-desc">
            Upload e-papers and get summaries
          </p>
        </div>

      </section>
    </main>
  );
}
