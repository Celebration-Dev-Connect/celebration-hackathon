// Every Launchpad name derives from the event prefix and a team slug (data-model.md).
// Keep this the single source of naming rules so the CLI, tests, and docs agree.

export const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;
export const APP_SECRET_PATTERN = /^APP_[A-Z0-9_]{1,60}$/;
export const RESERVED_APP_SECRETS = new Set(["APP_DATABASE_URL", "APP_PORT"]);

/** Slugs starting with this are reserved for smoke-test teams; smoke-test cleanup deletes them. */
export const TEST_SLUG_PREFIX = "test-";

export class NamingError extends Error {}

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

export function assertSlug(slug: string, { allowTest = false } = {}): string {
  if (!isValidSlug(slug)) {
    throw new NamingError(
      `"${slug}" isn't a valid team slug: use 1–40 lowercase letters, digits, or hyphens, not starting or ending with a hyphen.`,
    );
  }
  if (!allowTest && slug.startsWith(TEST_SLUG_PREFIX)) {
    throw new NamingError(
      `"${slug}" starts with "${TEST_SLUG_PREFIX}", which is reserved for the smoke test. Use "demo-…" for manual test teams.`,
    );
  }
  return slug;
}

/** Turn a team name like "The Wise Men!" into a slug like "the-wise-men". */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function isValidAppSecretName(name: string): boolean {
  return APP_SECRET_PATTERN.test(name) && !RESERVED_APP_SECRETS.has(name);
}

/** APP_OPENAI_API_KEY → OPENAI_API_KEY */
export function appSecretEnvName(name: string): string {
  return name.replace(/^APP_/, "");
}

export function names(prefix: string, slug: string) {
  return {
    repo: `${prefix}-${slug}`,
    service: `${prefix}-${slug}`,
    ecrRepo: `${prefix}/${slug}`,
    database: `${prefix}_${slug.replaceAll("-", "_")}`,
    logGroup: `/launchpad/${prefix}/${slug}`,
    databaseSecret: `launchpad/${prefix}/${slug}/database-url`,
    heldParam: `/launchpad/${prefix}/${slug}/held`,
    lastImageParam: `/launchpad/${prefix}/${slug}/last-image`,
  };
}

/** "xmas26-wise-men" → "wise-men"; undefined if the repo isn't a Launchpad team repo. */
export function slugFromRepo(prefix: string, repoName: string): string | undefined {
  const head = `${prefix}-`;
  if (!repoName.startsWith(head)) return undefined;
  const slug = repoName.slice(head.length);
  return isValidSlug(slug) ? slug : undefined;
}

export function eventNames(prefix: string) {
  return {
    base: `launchpad-${prefix}`,
    cluster: `launchpad-${prefix}`,
    closedParam: `/launchpad/${prefix}/closed`,
    scoreboardService: `${prefix}-scoreboard`,
    scoreboardDatabaseSecret: `launchpad/${prefix}/scoreboard/database-url`,
    scoreboardPasscodeSecret: `launchpad/${prefix}/scoreboard/passcode`,
    pausedEcrRepo: `launchpad/${prefix}/paused`,
    dbAdminEcrRepo: `launchpad/${prefix}/db-admin`,
  };
}
