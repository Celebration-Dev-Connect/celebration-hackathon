// The Launchpad panel (US10, research R9): see every team app and restart, take offline / bring
// back, or reset its database, using the scoreboard's own task role. Also serves team logs.
// Without AWS settings it reports `available: false` and every action is refused (FR-032).

import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
  ResourceNotFoundException,
} from "@aws-sdk/client-cloudwatch-logs";
import {
  DescribeExpressGatewayServiceCommand,
  DescribeServicesCommand,
  DescribeTasksCommand,
  ECSClient,
  ListServicesCommand,
  RunTaskCommand,
  UpdateExpressGatewayServiceCommand,
  UpdateServiceCommand,
} from "@aws-sdk/client-ecs";
import {
  GetParameterCommand,
  ParameterNotFound,
  PutParameterCommand,
  SSMClient,
} from "@aws-sdk/client-ssm";
import { eq, sql } from "drizzle-orm";
import type { Config } from "../config";
import type { Db } from "../db/client";
import { panelAction, team } from "../db/schema";
import { redact } from "../domain/redact";
import { AppError } from "../middleware/errors";

/** The three SDK clients, as a seam for tests (only `send` is used). */
export interface LaunchpadAws {
  ecs: { send: (command: never) => Promise<unknown> };
  ssm: { send: (command: never) => Promise<unknown> };
  logs: { send: (command: never) => Promise<unknown> };
}

export interface TeamApp {
  slug: string;
  service: string;
  url: string | null;
  running: number;
  desired: number;
  healthy: boolean;
  status: "up" | "starting" | "down" | "offline" | "not deployed";
  lastDeployAt: string | null;
  held: boolean;
  databaseBytes: number | null;
}

export type PanelActionKind = "restart" | "take-offline" | "bring-back" | "reset-database";

export interface LaunchpadSettings {
  prefix: string;
  cluster: string;
  region: string;
  pausedImage?: string;
  dbAdminTask?: string;
  subnets?: string[];
  appsSg?: string;
}

export function launchpadSettings(c: Config): LaunchpadSettings | undefined {
  if (!c.LAUNCHPAD_PREFIX || !c.LAUNCHPAD_CLUSTER || !c.AWS_REGION) return undefined;
  return {
    prefix: c.LAUNCHPAD_PREFIX,
    cluster: c.LAUNCHPAD_CLUSTER,
    region: c.AWS_REGION,
    pausedImage: c.LAUNCHPAD_PAUSED_IMAGE,
    dbAdminTask: c.LAUNCHPAD_DB_ADMIN_TASK,
    subnets: c.LAUNCHPAD_SUBNETS?.split(",").filter(Boolean),
    appsSg: c.LAUNCHPAD_APPS_SG,
  };
}

export function teamNames(prefix: string, slug: string) {
  return {
    service: `${prefix}-${slug}`,
    database: `${prefix}_${slug.replaceAll("-", "_")}`,
    logGroup: `/launchpad/${prefix}/${slug}`,
    heldParam: `/launchpad/${prefix}/${slug}/held`,
    lastImageParam: `/launchpad/${prefix}/${slug}/last-image`,
  };
}

interface ServiceInfo {
  serviceName?: string;
  serviceArn?: string;
  runningCount?: number;
  desiredCount?: number;
  deployments?: { createdAt?: Date; rolloutState?: string; status?: string }[];
}

interface ExpressInfo {
  service?: {
    activeConfigurations?: {
      primaryContainer?: { image?: string } & Record<string, unknown>;
      ingressPaths?: { endpoint?: string }[];
    }[];
  };
}

export class Launchpad {
  readonly available: boolean;
  private readonly aws?: LaunchpadAws;

  constructor(
    private readonly db: Db,
    readonly settings: LaunchpadSettings | undefined,
    aws?: LaunchpadAws,
  ) {
    this.available = !!settings;
    if (settings) {
      this.aws = aws ?? {
        ecs: new ECSClient({ region: settings.region }) as unknown as LaunchpadAws["ecs"],
        ssm: new SSMClient({ region: settings.region }) as unknown as LaunchpadAws["ssm"],
        logs: new CloudWatchLogsClient({
          region: settings.region,
        }) as unknown as LaunchpadAws["logs"],
      };
    }
  }

  private need() {
    if (!this.settings || !this.aws) throw new AppError(503, "Launchpad status unavailable here.");
    return { s: this.settings, aws: this.aws };
  }

  private send<T>(client: keyof LaunchpadAws, command: unknown): Promise<T> {
    return this.need().aws[client].send(command as never) as Promise<T>;
  }

  private serviceArn(slug: string) {
    // The service ARN is derivable from the cluster ARN, but Describe accepts names with the cluster.
    return teamNames(this.need().s.prefix, slug).service;
  }

  private async param(name: string): Promise<string | undefined> {
    try {
      const r = await this.send<{ Parameter?: { Value?: string } }>(
        "ssm",
        new GetParameterCommand({ Name: name }),
      );
      return r.Parameter?.Value;
    } catch (error) {
      if (
        error instanceof ParameterNotFound ||
        (error as { name?: string }).name === "ParameterNotFound"
      )
        return undefined;
      throw error;
    }
  }

  private async putParam(name: string, value: string) {
    await this.send(
      "ssm",
      new PutParameterCommand({ Name: name, Value: value, Type: "String", Overwrite: true }),
    );
  }

  private async describeExpress(slug: string): Promise<ExpressInfo | undefined> {
    const { s } = this.need();
    const services = await this.send<{ services?: ServiceInfo[] }>(
      "ecs",
      new DescribeServicesCommand({ cluster: s.cluster, services: [this.serviceArn(slug)] }),
    );
    const arn = services.services?.[0]?.serviceArn;
    if (!arn) return undefined;
    try {
      return await this.send<ExpressInfo>(
        "ecs",
        new DescribeExpressGatewayServiceCommand({ serviceArn: arn }),
      );
    } catch {
      return undefined;
    }
  }

  private async databaseBytes(slug: string): Promise<number | null> {
    try {
      const name = teamNames(this.need().s.prefix, slug).database;
      const r = await this.db.execute(sql`select pg_database_size(${name})::bigint as bytes`);
      const rows =
        (r as unknown as { rows?: { bytes: string | number }[] }).rows ??
        (r as unknown as { bytes: string }[]);
      const bytes = rows[0]?.bytes;
      return bytes === undefined ? null : Number(bytes);
    } catch {
      return null;
    }
  }

  /** Every team app (`<prefix>-*` except the scoreboard). */
  async listApps(): Promise<TeamApp[]> {
    const { s } = this.need();
    const arns: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await this.send<{ serviceArns?: string[]; nextToken?: string }>(
        "ecs",
        new ListServicesCommand({ cluster: s.cluster, nextToken }),
      );
      arns.push(...(page.serviceArns ?? []));
      nextToken = page.nextToken;
    } while (nextToken);
    const head = `${s.prefix}-`;
    const slugs = arns
      .map((a) => a.split("/").at(-1)!)
      .filter((n) => n.startsWith(head) && n !== `${s.prefix}-scoreboard`)
      .map((n) => n.slice(head.length))
      .sort();
    const apps: TeamApp[] = [];
    for (let i = 0; i < slugs.length; i += 10) {
      const batch = slugs.slice(i, i + 10);
      const described = await this.send<{ services?: ServiceInfo[] }>(
        "ecs",
        new DescribeServicesCommand({
          cluster: s.cluster,
          services: batch.map((b) => this.serviceArn(b)),
        }),
      );
      for (const slug of batch) {
        const svc = described.services?.find((x) => x.serviceName === this.serviceArn(slug));
        apps.push(await this.appFrom(slug, svc));
      }
    }
    return apps;
  }

  async app(slug: string): Promise<TeamApp> {
    const { s } = this.need();
    const described = await this.send<{ services?: ServiceInfo[] }>(
      "ecs",
      new DescribeServicesCommand({ cluster: s.cluster, services: [this.serviceArn(slug)] }),
    );
    return this.appFrom(slug, described.services?.[0]);
  }

  private async appFrom(slug: string, svc: ServiceInfo | undefined): Promise<TeamApp> {
    const n = teamNames(this.need().s.prefix, slug);
    const held = (await this.param(n.heldParam)) === "true";
    if (!svc?.serviceArn) {
      return {
        slug,
        service: n.service,
        url: null,
        running: 0,
        desired: 0,
        healthy: false,
        status: "not deployed",
        lastDeployAt: null,
        held,
        databaseBytes: await this.databaseBytes(slug),
      };
    }
    let url: string | null = null;
    try {
      const express = await this.send<ExpressInfo>(
        "ecs",
        new DescribeExpressGatewayServiceCommand({ serviceArn: svc.serviceArn }),
      );
      const endpoint = express.service?.activeConfigurations?.[0]?.ingressPaths?.[0]?.endpoint;
      if (endpoint)
        url = (endpoint.startsWith("http") ? endpoint : `https://${endpoint}`).replace(/\/?$/, "/");
    } catch {
      url = null;
    }
    const running = svc.runningCount ?? 0;
    const desired = svc.desiredCount ?? 0;
    const newest = [...(svc.deployments ?? [])].sort(
      (a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
    )[0];
    const rolling = newest?.rolloutState === "IN_PROGRESS";
    const healthy = running > 0 && running >= desired && !rolling;
    return {
      slug,
      service: n.service,
      url,
      running,
      desired,
      healthy,
      status: held
        ? "offline"
        : healthy
          ? "up"
          : rolling || running < desired
            ? "starting"
            : "down",
      lastDeployAt: newest?.createdAt?.toISOString() ?? null,
      held,
      databaseBytes: await this.databaseBytes(slug),
    };
  }

  /** The last N lines of a team's app log, redacted. `undefined` before the first deploy. */
  async logs(slug: string, lines: number): Promise<string[] | undefined> {
    if (slug === "scoreboard" || !/^[a-z0-9-]{1,40}$/.test(slug)) return undefined;
    const n = teamNames(this.need().s.prefix, slug);
    const since = Date.now() - 24 * 3600_000;
    const events: { timestamp?: number; message?: string }[] = [];
    let nextToken: string | undefined;
    try {
      // FilterLogEvents returns oldest first; page through the last day and keep the tail.
      for (let page = 0; page < 10; page++) {
        const r = await this.send<{
          events?: { timestamp?: number; message?: string }[];
          nextToken?: string;
        }>(
          "logs",
          new FilterLogEventsCommand({
            logGroupName: n.logGroup,
            startTime: since,
            nextToken,
            limit: 1000,
          }),
        );
        events.push(...(r.events ?? []));
        if (events.length > lines * 4) events.splice(0, events.length - lines);
        nextToken = r.nextToken;
        if (!nextToken) break;
      }
    } catch (error) {
      if (
        error instanceof ResourceNotFoundException ||
        (error as { name?: string }).name === "ResourceNotFoundException"
      )
        return undefined;
      throw error;
    }
    return events.slice(-lines).map((e) => {
      const at = e.timestamp ? new Date(e.timestamp).toISOString().slice(11, 19) : "";
      return redact(`${at} ${(e.message ?? "").trimEnd()}`);
    });
  }

  private async record(slug: string, action: PanelActionKind, result: string) {
    const [t] = await this.db.select({ id: team.id }).from(team).where(eq(team.slug, slug));
    if (t) await this.db.insert(panelAction).values({ teamId: t.id, action, result });
  }

  /** Runs an action, recording `ok` or the error (FR-031). */
  async run(slug: string, action: PanelActionKind): Promise<void> {
    try {
      if (action === "restart") await this.restart(slug);
      if (action === "take-offline") await this.takeOffline(slug);
      if (action === "bring-back") await this.bringBack(slug);
      if (action === "reset-database") await this.resetDatabase(slug);
      await this.record(slug, action, "ok");
    } catch (error) {
      await this.record(slug, action, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  async restart(slug: string) {
    const { s } = this.need();
    await this.send(
      "ecs",
      new UpdateServiceCommand({
        cluster: s.cluster,
        service: this.serviceArn(slug),
        forceNewDeployment: true,
      }),
    );
  }

  /** Swap in the paused image, keeping env and secrets; deploys refuse while held (spec 002). */
  async takeOffline(slug: string) {
    const { s } = this.need();
    if (!s.pausedImage) throw new AppError(503, "The paused image isn't configured.");
    const n = teamNames(s.prefix, slug);
    await this.putParam(n.heldParam, "true");
    await this.swapImage(slug, s.pausedImage);
  }

  /** Back to the team's last deployed image, then release the hold. */
  async bringBack(slug: string) {
    const { s } = this.need();
    const n = teamNames(s.prefix, slug);
    const image = await this.param(n.lastImageParam);
    if (!image) throw new AppError(409, "No previous deploy to bring back.");
    await this.swapImage(slug, image);
    await this.putParam(n.heldParam, "false");
  }

  private async swapImage(slug: string, image: string) {
    const express = await this.describeExpress(slug);
    const arn = (
      await this.send<{ services?: ServiceInfo[] }>(
        "ecs",
        new DescribeServicesCommand({
          cluster: this.need().s.cluster,
          services: [this.serviceArn(slug)],
        }),
      )
    ).services?.[0]?.serviceArn;
    const container = express?.service?.activeConfigurations?.[0]?.primaryContainer;
    if (!arn || !container) throw new AppError(404, "That team has no app deployed.");
    await this.send(
      "ecs",
      new UpdateExpressGatewayServiceCommand({
        serviceArn: arn,
        primaryContainer: { ...container, image } as never,
      }),
    );
  }

  /** Run db-admin `reset <slug>` and wait, then restart the app so it reconnects. */
  async resetDatabase(slug: string) {
    const { s } = this.need();
    if (!s.dbAdminTask || !s.subnets?.length || !s.appsSg) {
      throw new AppError(503, "Database reset isn't configured here.");
    }
    const started = await this.send<{ tasks?: { taskArn?: string }[]; failures?: unknown[] }>(
      "ecs",
      new RunTaskCommand({
        cluster: s.cluster,
        taskDefinition: s.dbAdminTask,
        launchType: "FARGATE",
        startedBy: "scoreboard",
        networkConfiguration: {
          awsvpcConfiguration: {
            subnets: s.subnets,
            securityGroups: [s.appsSg],
            assignPublicIp: "ENABLED",
          },
        },
        overrides: { containerOverrides: [{ name: "db-admin", command: ["reset", slug] }] },
      }),
    );
    const taskArn = started.tasks?.[0]?.taskArn;
    if (!taskArn)
      throw new Error(`db-admin didn't start: ${JSON.stringify(started.failures ?? [])}`);
    for (let i = 0; i < 60; i++) {
      const r = await this.send<{
        tasks?: { lastStatus?: string; containers?: { exitCode?: number }[] }[];
      }>("ecs", new DescribeTasksCommand({ cluster: s.cluster, tasks: [taskArn] }));
      const task = r.tasks?.[0];
      if (task?.lastStatus === "STOPPED") {
        const code = task.containers?.[0]?.exitCode;
        if (code !== 0) throw new Error(`db-admin reset failed (exit ${code ?? "unknown"})`);
        await this.restart(slug);
        return;
      }
      await new Promise((r2) => setTimeout(r2, this.pollMs));
    }
    throw new Error("db-admin reset timed out");
  }

  /** Overridable in tests. */
  pollMs = 5000;
}
