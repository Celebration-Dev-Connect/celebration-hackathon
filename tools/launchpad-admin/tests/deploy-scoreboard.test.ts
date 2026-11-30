import { describe, expect, it } from "vitest";
import {
  createServiceArgs,
  fastRolloutArgs,
  scoreboardContainer,
  scoreboardNames,
  updateServiceArgs,
  type ScoreboardDeploy,
} from "../src/commands/deploy-scoreboard.ts";

const d: ScoreboardDeploy = {
  prefix: "xmas26",
  region: "ca-central-1",
  account: "123456789012",
  eventTag: { key: "app", value: "devconnect-hackathon-2026" },
  theme: "christmas-2026",
  image: "123.dkr.ecr.ca-central-1.amazonaws.com/launchpad/xmas26/scoreboard:abc",
  databaseSecretArn:
    "arn:aws:secretsmanager:ca-central-1:123:secret:launchpad/xmas26/scoreboard/database-url-x",
  github: {
    org: "Celebration-Dev-Connect",
    clientId: "test-github-client",
    callbackUrl: "https://scoreboard.example/api/auth/github/callback",
    hostIds: ["101", "202"],
  },
  githubClientSecretArn: "arn:aws:secretsmanager:region:123:secret:github-client-secret",
  githubSessionSecretArn: "arn:aws:secretsmanager:region:123:secret:github-session-secret",
  launchpadSyncTokenArn: "arn:aws:secretsmanager:region:123:secret:launchpad-sync-token",
  lz: {
    cluster: "launchpad-xmas26",
    subnets: "subnet-a,subnet-b",
    apps_sg_id: "sg-1",
    task_execution_role_arn: "arn:team-exec",
    scoreboard_execution_role_arn: "arn:sb-exec",
    express_infrastructure_role_arn: "arn:infra",
    team_deploy_role_arn: "arn:deploy",
    db_admin_repo_url: "repo/db-admin",
    db_admin_task_definition: "launchpad-xmas26-db-admin",
    db_admin_log_group: "/launchpad/xmas26/db-admin",
    db_provisioner_function: "launchpad-xmas26-db-provisioner",
    paused_repo_url: "repo/paused",
    scoreboard_repo_url: "repo/scoreboard",
    scoreboard_task_role_arn: "arn:sb-task",
  },
};

const valueAfter = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

describe("deploy-scoreboard argument building (spec 001 contracts/deploy.md)", () => {
  it("names the service and log group from the prefix", () => {
    expect(scoreboardNames(d)).toEqual({
      service: "xmas26-scoreboard",
      serviceArn:
        "arn:aws:ecs:ca-central-1:123456789012:service/launchpad-xmas26/xmas26-scoreboard",
      logGroup: "/launchpad/xmas26/scoreboard",
    });
  });

  it("passes secrets by ARN and leaves the legacy passcode out of the deployment", () => {
    const c = scoreboardContainer(d);
    expect(c.secrets).toEqual([
      { name: "DATABASE_URL", valueFrom: d.databaseSecretArn },
      { name: "GITHUB_APP_CLIENT_SECRET", valueFrom: d.githubClientSecretArn },
      { name: "GITHUB_SESSION_SECRET", valueFrom: d.githubSessionSecretArn },
      { name: "LAUNCHPAD_SYNC_TOKEN", valueFrom: d.launchpadSyncTokenArn },
    ]);
    const envNames = c.environment.map((e) => e.name);
    expect(envNames).not.toContain("DATABASE_URL");
    expect(envNames).not.toContain("SCOREBOARD_PASSCODE");
    expect(envNames).not.toContain("GITHUB_APP_CLIENT_SECRET");
    expect(envNames).not.toContain("GITHUB_SESSION_SECRET");
    expect(envNames).not.toContain("LAUNCHPAD_SYNC_TOKEN");
  });

  it("gives the panel its Launchpad settings and the theme", () => {
    const env = Object.fromEntries(
      scoreboardContainer(d).environment.map((e) => [e.name, e.value]),
    );
    expect(env).toMatchObject({
      PORT: "8080",
      THEME: "christmas-2026",
      SCOREBOARD_AUTH_MODE: "hosted",
      GITHUB_ORG: d.github.org,
      GITHUB_APP_CLIENT_ID: d.github.clientId,
      GITHUB_CALLBACK_URL: d.github.callbackUrl,
      GITHUB_HOST_IDS: "101,202",
      AWS_REGION: "ca-central-1",
      LAUNCHPAD_PREFIX: "xmas26",
      LAUNCHPAD_CLUSTER: "launchpad-xmas26",
      LAUNCHPAD_PAUSED_IMAGE: "repo/paused:latest",
      LAUNCHPAD_DB_ADMIN_TASK: "launchpad-xmas26-db-admin",
      LAUNCHPAD_SUBNETS: "subnet-a,subnet-b",
      LAUNCHPAD_APPS_SG: "sg-1",
    });
  });

  it("can configure RSVP alongside hosted GitHub sign-in", () => {
    const rsvp = {
      origin: "https://celebration-dev-connect.github.io",
      closesAt: "2026-12-12T16:00:00.000Z",
    };
    const config = { ...d, rsvp };
    expect(scoreboardContainer(d).environment.map(({ name }) => name)).not.toContain("RSVP_ORIGIN");
    for (const args of [createServiceArgs(config), updateServiceArgs(config)]) {
      const container = JSON.parse(valueAfter(args, "--primary-container")!);
      const env = Object.fromEntries(
        container.environment.map(({ name, value }: { name: string; value: string }) => [
          name,
          value,
        ]),
      );
      expect(env).toMatchObject({
        SCOREBOARD_AUTH_MODE: "hosted",
        GITHUB_CALLBACK_URL: d.github.callbackUrl,
        RSVP_ORIGIN: rsvp.origin,
        RSVP_CLOSES_AT: rsvp.closesAt,
      });
    }
  });

  it("creates with the scoreboard's own roles, size, health check, network, and tag", () => {
    const a = createServiceArgs(d);
    expect(a.slice(0, 2)).toEqual(["ecs", "create-express-gateway-service"]);
    expect(valueAfter(a, "--execution-role-arn")).toBe("arn:sb-exec");
    expect(valueAfter(a, "--task-role-arn")).toBe("arn:sb-task");
    expect(valueAfter(a, "--infrastructure-role-arn")).toBe("arn:infra");
    expect(a).not.toContain("arn:team-exec");
    expect(valueAfter(a, "--cpu")).toBe("512");
    expect(valueAfter(a, "--memory")).toBe("1024");
    expect(valueAfter(a, "--health-check-path")).toBe("/healthz");
    expect(JSON.parse(valueAfter(a, "--scaling-target")!)).toEqual({
      minTaskCount: 1,
      maxTaskCount: 1,
    });
    expect(JSON.parse(valueAfter(a, "--network-configuration")!)).toEqual({
      securityGroups: ["sg-1"],
      subnets: ["subnet-a", "subnet-b"],
    });
    expect(JSON.parse(valueAfter(a, "--tags")!)).toEqual([
      { key: "app", value: "devconnect-hackathon-2026" },
    ]);
  });

  it("updates in place by service ARN with the same roles and container", () => {
    const a = updateServiceArgs(d);
    expect(valueAfter(a, "--service-arn")).toBe(scoreboardNames(d).serviceArn);
    expect(valueAfter(a, "--task-role-arn")).toBe("arn:sb-task");
    expect(JSON.parse(valueAfter(a, "--primary-container")!).image).toBe(d.image);
  });

  it("uses the fast canary rollout", () => {
    const cfg = JSON.parse(valueAfter(fastRolloutArgs(d), "--deployment-configuration")!);
    expect(cfg).toMatchObject({ strategy: "CANARY", bakeTimeInMinutes: 0 });
  });
});
