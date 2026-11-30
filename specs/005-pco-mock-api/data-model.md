# Data Model: Practice Planning Center

Three layers: the **catalog** (what PCO's API looks like, compiled from its OpenAPI documents),
the **data files** (what's in the invented church, editable by teams), and the **store** (the
in-memory copy the running stand-in serves and writes to). Field names inside records are always
PCO's own (see [research R2](research.md#r2-source-of-truth-pcos-published-openapi-documents)).

## Catalog (`catalog.json`, generated, read-only)

| Entity | Fields | Notes |
|---|---|---|
| **Product** | `key` (`people`, `services`, `groups`, `check-ins`, `giving`, `calendar`, `registrations`, `publishing`), `version` (pinned date), `basePath` (`/<key>/v2`), `scope` (OAuth scope name) | 8 entries. |
| **ResourceType** | `product`, `type` (PCO type, e.g. `Person`), `attributes` (name → `string`\|`integer`\|`number`\|`boolean`\|`date`\|`date_time`\|`array`\|`object`), `relationships` (name → `{ type, many }`), `assignableOnCreate[]`, `assignableOnUpdate[]` | Type names are unique within a product, not across (Check-Ins `Event` ≠ Groups `Event`). |
| **Route** | `product`, `template` (e.g. `/people/{person_id}/emails`), `kind` (`collection`\|`member`\|`to-one`\|`action`), `resourceType`, `parents[]` (`{ param, type, association }`), `methods` (`get`\|`post`\|`patch`\|`delete` → success status), `where[]` (attr + operators), `order[]`, `include[]`, `filter[]` | 1,158 routes. `kind` derived from the response envelope (`*_collection_envelope` → collection, `*_resource_envelope` with an id param → member, …). |
| **ErrorShape** | status → PCO error schema name and example | From each document's `components.responses`. |

## Data files (`pco-data/`, editable)

```
pco-data/
  (church.json, the public facts the generator reads, lives in the stand-in repo's scripts/)
  people/Person.json  people/Email.json  people/PhoneNumber.json  people/Address.json
  people/Household.json  people/Campus.json  people/Organization.json
  services/ServiceType.json  services/Plan.json  services/Item.json  services/Song.json
  services/Team.json  services/TeamPosition.json  services/PlanPerson.json
  groups/GroupType.json  groups/Group.json  groups/Membership.json  groups/Event.json
  check-ins/Event.json  check-ins/Location.json  check-ins/CheckIn.json
  giving/Fund.json  giving/Batch.json  giving/Donation.json  giving/Designation.json
  calendar/Event.json  calendar/EventInstance.json
  registrations/Signup.json  registrations/Registration.json  registrations/Attendee.json
  publishing/Channel.json  publishing/Series.json  publishing/Episode.json
```

**Record** (one array element):

| Field | Type | Rule |
|---|---|---|
| `id` | string of digits | Required; unique within the file. |
| `attributes` | object | Keys MUST be attributes of the file's ResourceType; values MUST match the catalog type (`date` = `YYYY-MM-DD`, `date_time` = ISO 8601). Missing attributes are served as `null`. |
| `relationships` | object | Keys MUST be relationship names of the type; values are an id (to-one) or array of ids (to-many), each MUST exist in the target type's file (same product, or `people/Person` for cross-product person links). |

**Validation** runs at start; the first failure stops the stand-in with
`<file> record <id>: <problem>` plus a suggestion for near-miss names. Files for record types with
no data may be absent.

### Cross-product identity

PCO products share people by id. In the invented church a person has the **same id** everywhere:
`people/Person` 1001 is also the `Person` 1001 in Services, Groups, Check-Ins, and Giving.
Product-local `Person` records (e.g. `services/Person`) are derived from `people/Person` at load
unless a team provides its own file for that product.

### Relationships the generator fills (main record types, FR-005b)

```text
Household ─< Person >─ Email, PhoneNumber, Address           (People)
ServiceType ─< Plan ─< Item >─ Song
ServiceType ─< Team ─< TeamPosition ; Plan ─< PlanPerson >─ Person, Team   (Services)
GroupType ─< Group ─< Membership >─ Person ; Group ─< Event   (Groups)
Event ─< Location ; Event ─< CheckIn >─ Person, Location      (Check-Ins)
Batch ─< Donation >─ Person ; Donation ─< Designation >─ Fund (Giving)
Event ─< EventInstance                                         (Calendar)
Signup ─< Registration ─< Attendee >─ Person                  (Registrations)
Channel ─< Series ─< Episode                                   (Publishing)
```

## Store (in memory, per running stand-in)

- Loaded from the data files at start; `POST /_practice/reset` reloads them.
- Writes change only the store (FR-009). Ids for new records: max numeric id of the type + 1.
- `created_at` / `updated_at` set on write; deleted records disappear from every list and
  relationship view.

### Lifecycle

```text
data files ──load+validate──▶ store ──GET──▶ responses
                 │ invalid            │ POST/PATCH/DELETE
                 ▼                    ▼
           refuse to start      store changes ──restart or /_practice/reset──▶ back to files
```

## Practice credentials

| Kind | Value (defaults) | Env override |
|---|---|---|
| Basic (PAT) | `pco_practice_app` : `pco_practice_secret` | `PCO_PRACTICE_APP_ID`, `PCO_PRACTICE_SECRET` |
| Bearer (OAuth) | `pco_practice_token` | `PCO_PRACTICE_TOKEN` |

Published, not secret. A team's app reads `PCO_BASE_URL`, `PCO_APP_ID`, `PCO_SECRET` (or
`PCO_TOKEN`), so switching to real PCO is a settings change (FR-012).
