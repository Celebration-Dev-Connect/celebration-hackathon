import { inviteUrl, rsvpUrl } from "./config.js";

if (inviteUrl) {
  document.querySelector("[data-invite]").href = inviteUrl;
  document.querySelector("[data-invite-title]").textContent = "Request a GitHub invite";
  document.querySelector("[data-invite-detail]").textContent = "Celebration-Dev-Connect";
}

if (rsvpUrl) {
  const checkbox = document.querySelector("[data-rsvp-toggle]");
  const form = document.querySelector("[data-rsvp-form]");
  const submit = form.querySelector("button");
  const status = form.querySelector("[data-rsvp-status]");
  const eventLink = document.querySelector("[data-event]");
  let complete = false;
  let requestId;

  document.querySelector("[data-rsvp-choice]").hidden = false;
  eventLink.hidden = true;

  checkbox.addEventListener("change", () => {
    form.hidden = !checkbox.checked;
    if (!checkbox.checked) form.reset();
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
    } catch {
      status.textContent = "Your RSVP couldn't be saved. Try again or contact an event organizer.";
      eventLink.hidden = false;
    } finally {
      submit.disabled = complete;
      checkbox.disabled = false;
    }
  });
}
