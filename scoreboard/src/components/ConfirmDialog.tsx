"use client";
// A small in-page confirm (never window.confirm on the projector machine; reusable on host screens).

import { useEffect, useRef } from "react";

export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.open && !d.open) d.showModal();
    if (!props.open && d.open) d.close();
  }, [props.open]);

  return (
    <dialog
      ref={ref}
      onCancel={props.onCancel}
      style={{
        border: 0,
        borderRadius: 12,
        padding: "1rem",
        maxWidth: "22rem",
        background: "var(--bg)",
        color: "var(--text)",
        boxShadow: "0 10px 40px rgb(0 0 0 / 0.5)",
      }}
    >
      <h2 style={{ marginTop: 0, fontSize: "1.15rem" }}>{props.title}</h2>
      {props.body && <p style={{ color: "var(--muted)" }}>{props.body}</p>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button
          onClick={props.onCancel}
          style={{
            minHeight: 44,
            padding: "0 1rem",
            borderRadius: 10,
            border: 0,
            background: "var(--panel)",
            color: "var(--text)",
          }}
        >
          Cancel
        </button>
        <button
          onClick={props.onConfirm}
          style={{
            minHeight: 44,
            padding: "0 1rem",
            borderRadius: 10,
            border: 0,
            fontWeight: 700,
            background: props.danger ? "#b91c1c" : "var(--accent)",
            color: props.danger ? "#fff" : "var(--bg)",
          }}
        >
          {props.confirmLabel ?? "Confirm"}
        </button>
      </div>
    </dialog>
  );
}
