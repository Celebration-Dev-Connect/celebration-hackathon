"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api";
import { FestiveBackdrop } from "@/components/FestiveBackdrop";
import { useTheme } from "@/lib/theme";
import { usePoll } from "@/lib/usePoll";
import styles from "./host.module.css";
import { BackupNudge } from "./BackupNudge";
import { SignIn } from "./SignIn";

const TABS = [
  { href: "/host/people", label: "People" },
  { href: "/host/teams", label: "Teams" },
  { href: "/host/score", label: "Score" },
  { href: "/host/challenges", label: "Challenges" },
  { href: "/host/ceremony", label: "Ceremony" },
  { href: "/host/data", label: "Data" },
  { href: "/host/launchpad", label: "Launchpad" },
];

interface HostSession {
  rev?: number;
  signedIn: boolean;
  authMode: "hosted" | "offline";
  githubAvailable: boolean;
}

export default function HostLayout({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const path = usePathname();
  const { data: session, refresh } = usePoll<HostSession>("/api/host/session", 5000);

  if (!session) return null;
  if (!session.signedIn) {
    return (
      <SignIn
        mode={session.authMode}
        githubAvailable={session.githubAvailable}
        onSignedIn={refresh}
      />
    );
  }

  return (
    <>
      <FestiveBackdrop theme={theme} />
      <div className={styles.shell}>
        <header className={styles.header}>
          <span className={styles.title}>{theme?.appName ?? "Scoreboard"} · Host</span>
          <button
            className={styles.ghost}
            onClick={() => void api("DELETE", "/api/host/session").then(refresh)}
          >
            Sign out
          </button>
        </header>
        <BackupNudge />
        <main className={styles.main}>{children}</main>
        <nav className={styles.tabs} aria-label="Host sections">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className={`${styles.tab} ${path?.startsWith(tab.href) ? styles.active : ""}`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}
