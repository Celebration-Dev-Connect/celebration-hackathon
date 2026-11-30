# db-admin

One-off ECS task that creates, provisions, resets, drops, sizes, and isolation-checks team databases from inside the VPC.

| Command | Who runs it | What it does |
|---|---|---|
| `create <slug>` | hosts (`db create`, `create-repos`) | Creates or repairs: makes the login, database, and secret, and sets a new password if the secret is missing. |
| `provision <slug>` | the `db-provisioner` function, on a team's first deploy | Create-only, under a per-team advisory lock. Exit 0 and prints `created` or `exists`; exit 3 if the database exists without its secret (a host runs `db create`); exit 2 for `scoreboard` or an invalid slug. Never drops or changes a password. |
| `reset <slug>` | hosts, the scoreboard's Reset button | Empties the database; same connection string. |
| `drop <slug>` | `teardown`, `smoke-test` cleanup | Drops the database, login, and secret. |
| `size <slug>` | hosts | Prints the database size. |
| `check-isolation <a> <b>` | `smoke-test` | Passes only if team A's login can't open team B's database. |
