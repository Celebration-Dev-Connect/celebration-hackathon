"use client";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import styles from "./host.module.css";

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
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
