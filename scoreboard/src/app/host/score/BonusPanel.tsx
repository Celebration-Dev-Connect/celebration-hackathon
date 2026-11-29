"use client";
// Fellowship bonuses and corrections (FR-006): pick a type (points default from the theme), adjust
// the amount if needed, and give a reason. No multiplier.

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import styles from "../admin.module.css";

interface BonusType {
  id: string;
  name: string;
  points: number;
}

export function BonusPanel({
  teamId,
  title,
  onDone,
}: {
  teamId: string | undefined;
  title: string;
  onDone: (message: { text: string; error?: boolean }) => void;
}) {
  const [types, setTypes] = useState<BonusType[]>([]);
  const [typeId, setTypeId] = useState<string>();
  const [points, setPoints] = useState<number>(0);
  const [reason, setReason] = useState("");

  useEffect(() => {
    void api<BonusType[]>("GET", "/api/admin/awards/bonus-types").then(setTypes);
  }, []);

  function pick(type: BonusType) {
    setTypeId(type.id);
    setPoints(type.points);
  }

  async function give() {
    if (!teamId || !typeId) return;
    try {
      const r = await api<{ points: number }>("POST", "/api/admin/awards/bonus", {
        teamId,
        bonusTypeId: typeId,
        points,
        reason,
      });
      onDone({ text: `Bonus ${r.points > 0 ? "+" : ""}${r.points} recorded.` });
      setReason("");
      setTypeId(undefined);
    } catch (err) {
      onDone({
        text: err instanceof ApiError ? err.message : "Couldn't add that bonus.",
        error: true,
      });
    }
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <strong>{title}</strong>
      {!teamId && <span className={styles.muted}>Pick a team above first.</span>}
      <div className={`${styles.row} ${styles.wrap}`}>
        {types.map((b) => (
          <button
            key={b.id}
            aria-pressed={typeId === b.id}
            className={`${styles.chip} ${typeId === b.id ? styles.chipOn : ""}`}
            style={{ minHeight: 44 }}
            onClick={() => pick(b)}
          >
            {b.name} {b.points > 0 ? "+" : ""}
            {b.points}
          </button>
        ))}
      </div>
      {typeId && (
        <>
          <label className={styles.row}>
            <span className={styles.grow}>Points</span>
            <input
              className={styles.input}
              style={{ width: "6rem" }}
              type="number"
              min={-500}
              max={500}
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
            />
          </label>
          <input
            className={styles.input}
            placeholder="Reason (required, shown on the projector)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button
            className={styles.button}
            disabled={!teamId || !reason.trim() || points === 0}
            onClick={() => void give()}
          >
            Give bonus
          </button>
        </>
      )}
    </section>
  );
}
