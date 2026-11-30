import { inviteUrl, rsvpUrl } from "./config.js";

const hackathonCard = document.querySelector(".hackathon-card");
const hackathonForm = document.querySelector("[data-rsvp-form]");
const hackathonStartsAt = Date.parse("2026-12-12T16:00:00Z"); // 10 a.m. Edmonton time
let hackathonTimer;

function updateHackathonVisibility() {
  globalThis.clearTimeout(hackathonTimer);
  const remaining = hackathonStartsAt - Date.now();
  hackathonCard.hidden = remaining <= 0;
  if (hackathonCard.hidden) {
    hackathonForm.hidden = true;
    return;
  }
  hackathonTimer = globalThis.setTimeout(
    updateHackathonVisibility,
    Math.min(remaining, 2_147_483_647),
  );
}

updateHackathonVisibility();
document.addEventListener("visibilitychange", updateHackathonVisibility);

if (inviteUrl) {
  document.querySelector("[data-invite]").href = inviteUrl;
  document.querySelector("[data-invite-title]").textContent = "Request a GitHub invite";
  document.querySelector("[data-invite-detail]").textContent = "Celebration-Dev-Connect";
}

if (rsvpUrl && !hackathonCard.hidden) {
  const checkbox = document.querySelector("[data-rsvp-toggle]");
  const form = hackathonForm;
  const submit = form.querySelector('button[type="submit"]');
  const status = form.querySelector("[data-rsvp-status]");
  const lookupButton = form.querySelector("[data-lookup-button]");
  const lookupHandle = form.querySelector("[data-lookup-handle]");
  const lookupStatus = form.querySelector("[data-lookup-status]");
  const name = form.elements.displayName;
  let complete = false;
  let requestId;
  let lookup;

  document.querySelector("[data-rsvp-choice]").hidden = false;
  document.querySelector("[data-rsvp-availability]").hidden = true;

  checkbox.addEventListener("change", () => {
    form.hidden = !checkbox.checked;
    if (!checkbox.checked) {
      lookup?.abort();
      lookupStatus.textContent = "";
      form.reset();
    }
  });

  lookupButton.addEventListener("click", async () => {
    const handle = lookupHandle.value.trim().replace(/^@/, "");
    if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(handle)) {
      lookupStatus.textContent = "Enter a GitHub username to look up.";
      return;
    }
    if (submit.disabled || lookupButton.disabled || complete) return;
    const originalName = name.value;
    const attempt = new globalThis.AbortController();
    lookup = attempt;
    lookupButton.disabled = true;
    lookupStatus.textContent = "Looking up your GitHub name…";
    try {
      const response = await fetch(`https://api.github.com/users/${encodeURIComponent(handle)}`, {
        credentials: "omit",
        signal: globalThis.AbortSignal.any([attempt.signal, globalThis.AbortSignal.timeout(5_000)]),
      });
      if (!response.ok) throw new Error("GitHub lookup failed");
      const profile = await response.json();
      if (attempt.signal.aborted || submit.disabled || complete) return;
      const displayName = typeof profile.name === "string" ? profile.name.trim() : "";
      if (!displayName || displayName.length > 60) {
        lookupStatus.textContent = "Type a display name up to 60 characters.";
      } else if (name.value === originalName) {
        name.value = displayName;
        lookupStatus.textContent = "GitHub name filled in. You can edit it.";
      } else {
        lookupStatus.textContent = "Your typed name was kept.";
      }
    } catch {
      if (!attempt.signal.aborted)
        lookupStatus.textContent = "GitHub lookup is unavailable. You can type your name.";
    } finally {
      lookup = undefined;
      lookupButton.disabled = complete;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!checkbox.checked || submit.disabled || complete) return;

    const displayName = form.elements.displayName.value.trim();
    if (!displayName) {
      status.textContent = "Enter your display name.";
      form.elements.displayName.focus();
      return;
    }

    submit.disabled = true;
    checkbox.disabled = true;
    lookup?.abort();
    lookupStatus.textContent = "";
    requestId ??= crypto.randomUUID();
    status.textContent = "Submitting…";
    try {
      const response = await fetch(rsvpUrl, {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          displayName,
          dietary: form.elements.dietary.value.trim(),
        }),
      });
      if (response.status !== 201) throw new Error("RSVP not saved");
      form.reset();
      status.textContent = "You're registered for the hackathon.";
      complete = true;
      lookupButton.disabled = true;
    } catch {
      status.textContent = "Your RSVP couldn't be saved. Try again or contact an event organizer.";
    } finally {
      submit.disabled = complete;
      checkbox.disabled = false;
    }
  });
}
