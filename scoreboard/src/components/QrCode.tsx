"use client";
// A QR code to the attendee view (US9), drawn in the browser from this page's own address, so it
// is right on AWS and on the backup laptop alike.

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import styles from "./Panels.module.css";

export function QrCode({ label }: { label: string }) {
  const [src, setSrc] = useState<string>();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const target = `${window.location.origin}/`;
    void QRCode.toDataURL(target, {
      margin: 1,
      width: 360,
      color: { dark: "#000000", light: "#ffffff" },
    }).then((data) => {
      setSrc(data);
      setUrl(target.replace(/^https?:\/\//, "").replace(/\/$/, ""));
    });
  }, []);
  if (!src) return null;
  return (
    <div className={`${styles.panel} ${styles.qr}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="QR code to the live standings" className={styles.qrImage} />
      <div>
        <div className={styles.panelLabel}>{label}</div>
        <div className={styles.qrUrl}>{url}</div>
      </div>
    </div>
  );
}
