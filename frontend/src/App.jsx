// src/App.jsx
import React, { useEffect, useState } from "react";
import { Routes, Route, useNavigate, Link } from "react-router-dom";

import Home from "./pages/Home";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import ArticleSummarizer from "./pages/ArticleSummarizer";
import PdfSummarizer from "./pages/PdfSummarizer";
import NewspaperSummarizer from "./pages/NewspaperSummarizer";
import ProtectedRoute from "./components/ProtectedRoute";

import { auth } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";

export default function App() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);

  // Track login state (shows user name + logout)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u || null);
    });
    return () => unsub();
  }, []);

  return (
    <div className="app-root">
      {/* Header */}
      <header className="header">
        <div className="header-inner">

          {/* Title (click to home) */}
          <div className="site-title">
            <Link
              to="/"
              style={{
                color: "inherit",
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              DocuThinker
            </Link>
          </div>

          {/* Right side buttons */}
          <div className="auth-buttons">
            {user ? (
              <>
                <span style={{ color: "#dbeafe", marginRight: "8px" }}>
                  {user.displayName || user.email}
                </span>

                <button
                  className="auth-btn"
                  onClick={async () => {
                    await signOut(auth);
                    navigate("/");
                  }}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  className="auth-btn"
                  onClick={() => navigate("/auth?mode=signin")}
                >
                  Sign In
                </button>

                <button
                  className="auth-btn sign-up"
                  onClick={() => navigate("/auth?mode=signup")}
                >
                  Sign Up
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Routes */}
      <Routes>
        <Route path="/" element={<Home user={user} />} />

        <Route path="/auth" element={<AuthPage />} />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        {/* Separate summarization pages */}
        <Route
          path="/summarize/article"
          element={
            
              <ArticleSummarizer />
           
          }
        />

        <Route
          path="/summarize/pdf"
          element={
            <ProtectedRoute>
              <PdfSummarizer />
            </ProtectedRoute>
          }
        />

        <Route
          path="/summarize/newspaper"
          element={
            <ProtectedRoute>
              <NewspaperSummarizer />
            </ProtectedRoute>
          }
        />
      </Routes>
    </div>
  );
}
