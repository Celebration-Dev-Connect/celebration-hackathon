"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import styles from "./host.module.css";

export function SignIn({
  mode,
  githubAvailable,
  onSignedIn,
}: {
  mode: "hosted" | "offline";
  githubAvailable: boolean;
  onSignedIn: () => void;
}) {
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api("POST", "/api/host/session", { passcode });
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach the scoreboard.");
    } finally {
      setBusy(false);
    }
  }

  if (mode === "hosted") {
    const outcome = new URLSearchParams(window.location.search).get("github");
    return (
      <div className={styles.signIn}>
        <h1>Host sign-in</h1>
        {githubAvailable ? (
          <a className={styles.button} href="/api/auth/github/start?purpose=host">
            Sign in with GitHub
          </a>
        ) : (
          <p role="status">GitHub sign-in is unavailable.</p>
        )}
        {outcome === "denied" && (
          <p className={styles.error}>Use a designated DevConnect host account.</p>
        )}
        {(outcome === "retry" || outcome === "unavailable") && (
          <p className={styles.error}>GitHub sign-in didn’t finish. Try again.</p>
        )}
      </div>
    );
  }

  return (
    <form className={styles.signIn} onSubmit={submit}>
      <h1>Host sign-in</h1>
      <input
        className={styles.input}
        type="password"
        autoComplete="current-password"
        placeholder="Host passcode"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        autoFocus
      />
      <button className={styles.button} disabled={busy || !passcode}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      {error && <p className={styles.error}>{error}</p>}
    </form>
  );
}
