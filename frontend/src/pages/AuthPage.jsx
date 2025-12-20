// src/pages/AuthPage.jsx
import React from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
} from "firebase/auth";
import { auth } from "../firebase";

export default function AuthPage() {
  const [modeParams] = useSearchParams();
  const initialMode = modeParams.get("mode") === "signup" ? "signup" : "signin";
  const [mode, setMode] = React.useState(initialMode);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const navigate = useNavigate();

  React.useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // simple validators
  const validate = () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Please enter a valid email address.");
      return false;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return false;
    }
    setError("");
    return true;
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName) {
        await updateProfile(userCredential.user, { displayName });
      }
      // redirect after signup
      navigate("/");
    } catch (err) {
      // map firebase error codes to friendly messages
      console.error(err);
      setError(mapAuthCodeToMessage(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      navigate("/"); // redirect to home page after login
    } catch (err) {
      console.error(err);
      setError(mapAuthCodeToMessage(err.code));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError("Enter the email to receive password reset link.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      setError("Password reset email sent. Check your inbox.");
    } catch (err) {
      setError(mapAuthCodeToMessage(err.code));
    }
  };

  return (
    <div className="auth-page-root">
      <div className="auth-card">
        <h1 className="auth-title">{mode === "signin" ? "Welcome Back" : "Create account"}</h1>

        <form onSubmit={mode === "signin" ? handleSignIn : handleSignUp} className="auth-form">
          {mode === "signup" && (
            <label className="auth-label">
              Name
              <input
                className="auth-input"
                placeholder="Your name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
          )}

          <label className="auth-label">
            Email
            <input
              className="auth-input"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="auth-label">
            Password
            <input
              className="auth-input"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Please wait..." : mode === "signin" ? "Sign In" : "Create account"}
          </button>

          {mode === "signin" ? (
            <div className="auth-footer">
              <button type="button" className="link-like" onClick={handleReset}>
                Forgot password?
              </button>
              <div>
                Don't have an account?{" "}
                <button
                  type="button"
                  className="link-like"
                  onClick={() => {
                    setMode("signup");
                    setError("");
                  }}
                >
                  Sign up
                </button>
              </div>
            </div>
          ) : (
            <div className="auth-footer">
              <div>
                Already have account?{" "}
                <button
                  type="button"
                  className="link-like"
                  onClick={() => {
                    setMode("signin");
                    setError("");
                  }}
                >
                  Sign in
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

function mapAuthCodeToMessage(code) {
  switch (code) {
    case "auth/email-already-in-use":
      return "This email is already in use.";
    case "auth/invalid-email":
      return "Invalid email address.";
    case "auth/wrong-password":
      return "Incorrect password.";
    case "auth/user-not-found":
      return "User not found. Sign up first.";
    case "auth/weak-password":
      return "Weak password. Use at least 6 characters.";
    default:
      return "Authentication failed. Try again.";
  }
}
