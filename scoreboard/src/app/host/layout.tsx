"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useTheme } from "@/lib/theme";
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

export default function HostLayout({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const path = usePathname();
  const [signedIn, setSignedIn] = useState<boolean>();

  useEffect(() => {
    void api<{ signedIn: boolean }>("GET", "/api/host/session").then((r) =>
      setSignedIn(r.signedIn),
    );
  }, []);

  if (signedIn === undefined) return null;
  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.title}>{theme?.appName ?? "Scoreboard"} · Host</span>
        <button
          className={styles.ghost}
          onClick={() => void api("DELETE", "/api/host/session").then(() => setSignedIn(false))}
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
  );
}
