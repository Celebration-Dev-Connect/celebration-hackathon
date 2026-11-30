# Contract: the stand-in's HTTP behaviour

The stand-in answers exactly as PCO's API does for the pinned versions
([research R1–R2](../research.md)). This file lists only the rules the engine implements and
where it knowingly differs. The authority for addresses, fields, and response schemas is the
OpenAPI document of each product, shipped in the stand-in repo under `openapi/`.

Base URL: `http://127.0.0.1:4010` (inside a team container) or `http://localhost:4010` (laptop).
Paths are PCO's: `/people/v2/people`, `/services/v2/service_types/1/plans`, …

## Requests

| Rule | Behaviour |
|---|---|
| Auth | Basic `pco_practice_app:pco_practice_secret` or `Bearer pco_practice_token`. Missing/other → **401** PCO `UnauthorizedError`. Never forwarded anywhere. |
| User-Agent | Missing → **403**. |
| Version | `X-PCO-API-Version` optional. Response always sets `X-PCO-API-Version: <pinned>`; a different requested date adds `X-PCO-Practice-Note`. |
| Rate limit | 100 requests / 20 s per credential (sliding window). Every response: `X-PCO-API-Request-Rate-Limit: 100`, `X-PCO-API-Request-Rate-Period: 20 seconds`, `X-PCO-API-Request-Rate-Count: n`. Over → **429** + `Retry-After` + PCO body. `PCO_PRACTICE_RATE_LIMIT=off` disables. |
| Unknown path or method | **404** PCO `NotFound`-style body (method not in catalog for that path → 404, as PCO). |

## Reads

| Feature | Behaviour |
|---|---|
| `GET /` | Practice index: products, versions, credentials, links to each `/<product>/v2`. (Not a PCO endpoint.) |
| `GET /<product>/v2` | That product's `Organization` record. |
| Collection | `data[]`, `included[]` (when asked), `links {self, next?, prev?}`, `meta {total_count, count, next?.offset, prev?.offset, can_include, can_order_by, can_query_by, parent?}`. |
| `per_page` | 1–100, default 25; values above 100 are served as 100; below 1 → **400**. |
| `offset` | ≥ 0; past the end → empty `data`, no `next`. |
| `where[attr]=v` | Only attrs in the route's `where` list (others → **400** `InvalidParameter`-style). Strings: case-insensitive equal; `%v`, `v%`, `%v%` = suffix/prefix/contains. Numbers/dates/booleans: equality after parsing. |
| `where[attr][gt\|gte\|lt\|lte]=v` | Numeric / date / date_time comparison. |
| `where[assoc][attr]=v` | Records with at least one related `assoc` record matching. |
| `where[<rel>_id]=v` | For query names that aren't attributes (`team_id`, `series_id`, `location_ids`): the linked record's id. |
| `order` | Comma list from the route's `order` enum; `-` = descending; ties by id. Unknown → **400**. |
| `include` | Comma list from the route's `include` enum, dotted up to two levels; related records go to `included` once each; `relationships.<name>.data` filled. Unknown → **400**. |
| `filter` | Values from the route's enum accepted. Common ones are simulated (Plan `future`/`past`, PlanPerson `confirmed`/`not_declined`, Donation `succeeded`, CheckIn `regular`/`guest`/`volunteer`/`checked_out`, EventInstance `future`/`canceled`, Episode `published_live`, Attendee `active`/`waitlist`/`canceled`); others are ignored and `X-PCO-Practice-Note` names them. `future`/`past` use the clock, or `PCO_PRACTICE_NOW`. |
| `fields[Type]` | Accepted; attributes trimmed to the listed ones. |
| Member | `data {type, id, attributes, relationships, links}`; unknown id → **404**. |
| Nested collection | Children linked to the parent id (data-model "nested resolution"); parent missing → **404**; `meta.parent` set. |
| To-one route | The related record or `data: null`. |

Every record: `id` string; `type` PCO type; every catalog attribute present (`null` if absent);
`relationships` for every catalog relationship (`data` filled for to-one always, to-many when
included); `links.self` = full URL on the stand-in.

## Writes

| Method | Behaviour |
|---|---|
| `POST` collection | Body `{"data":{"type":T,"attributes":{...}}}`. Attributes must be in `assignableOnCreate` (else **422** `ForbiddenAttributeError`) and type-correct (else **422** `ValidationError`); `<rel>_id` attributes set relationships (target must exist, else 422). On a nested route the parent link is set automatically. → **201** with the new record. |
| `PATCH` member | Same rules with `assignableOnUpdate` → **200** with the record. |
| `DELETE` member | → **204**; the record leaves every list and relationship. |
| `POST` action route | → documented success status (201), empty `data`, no effect. |
| Read-only products | Check-Ins and Registrations have no write operations in their OpenAPI → **404** like any unknown method. |
| Bad JSON / wrong `type` | **400** / **422** `InvalidPayloadError`. |

## Practice-only endpoints (prefix `/_practice`, never in PCO)

| Endpoint | Behaviour |
|---|---|
| `GET /_practice/health` | 200 `{"ok":true,"records":n}`; no auth (for `with-pco` readiness). |
| `POST /_practice/reset` | Reload the data files; 204. Requires practice auth. |

## Known differences from real PCO (documented in the guide)

- One organization, everything visible: no per-user permissions.
- To-one associations that PCO documents with a list response (a person's `marital_status`)
  return 0 or 1 record.
- Named `filter=` scopes: only the common ones listed above are applied.
- Search-style attributes (`search_name`, `search_name_or_email`) match case-insensitive substring.
- File/avatar URLs point to placeholder images; uploads are refused with 422.
- Webhooks aren't sent (layout and signature are documented in the guide).
- OAuth endpoints (`/oauth/*`) aren't served; use the practice bearer token directly.
