# Quickstart run 1: Practice Planning Center (2026-11-30)

Stand-in `v1.0.0` (Celebration-Dev-Connect/pco-practice-api), macOS, Node 24.15, Docker 29.

| Scenario | Result | Evidence |
|---|---|---|
| 1. Serve and read | ✅ | `npx` from an empty folder: ready in 7.5 s first run, 2.1 s cached; 0.1 s from a clone. People list: `total_count` 220, `links.next`, 10 people with 12 included emails/phones; `where[first_name]=ma%` → 11 (Mary, Maya, Mateo…); latest Sunday plan Dec 13 with 3 plan times; groups with Faith Groups type. |
| 2. PCO's edges | ✅ (automated) | `tests/edges.test.mjs`: 401, 403 without User-Agent, 404 layout, 101st request → 429 `Retry-After: 10` with PCO's message, per-credential counts, version header + note. |
| 3. Writes | ✅ (automated) | `tests/writes.test.mjs`: 201 with id 1221, found by `where`, 422 forbidden/unknown/type, 404 on Check-Ins writes, reset restores. |
| 4. Bring it in and deploy | ◐ partial | `init` on copies of the real Node and Python starters: files added, Dockerfile patched once, re-run is a no-op. Their added tests pass against the stand-in, and fail (exit 1, file and record named) with broken `pco-data/`. Python image with `COPY --from` + `with-pco`: the app sees "Mary Example"; broken data stops the container at start; killing the stand-in stops the container. **Not yet run: a real Launchpad deploy**, blocked until the GHCR package is made public (anonymous pull currently `unauthorized`). |
| 5. Tailor the data | ✅ (automated) | `tests/edit-flow.test.mjs`: 12 volunteers + positions + plan people → `check` passes (4,804 records), served under plan 7; typo and dangling id stop `check` and start-up with `<file> record <id>: <problem>`. |
| 6. Agents | ☐ not run | T043. |
| 7. Accuracy | ✅ / ☐ | Conformance: 30 operations, 0 schema differences. Audit: emails only `@example.com/org`, phones only `555-01xx`, no token shapes. SC-005 (a host's own PCO account) not run: needs a host's credentials. |

## Still to do

1. Make the package public: GitHub → org packages → `pco-practice-api` → Settings → Change visibility → Public.
2. T042: one Node and one Python deploy from a fresh `--template` repo, then delete the test repos.
3. T043: five agent trials and SC-005.
