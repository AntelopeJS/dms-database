import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { type Db, MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";

/** The backend's environment overlay: the `VERIFY_DATABASE_*` options a journey restarts the backend with. */
export type Env = Readonly<Record<string, string>>;

/** How the backend runs: on the build (`ajs project start`), or in development mode, which loads a module the build lacks. */
export type BackendMode = "production" | "dev";

/** The credentials of an account a journey signs in as. */
export interface Account {
  readonly email: string;
  readonly password: string;
}

/** What the backend answered: `status` is `null` and `error` set when it did not answer. */
export interface Answer {
  readonly status: number | null;
  readonly body: unknown;
  readonly error: string | null;
}

/** The administrator a reset onboarded, and the bearer token its login answered. */
interface Session {
  readonly account: Account;
  readonly token: string;
}

/** What a test needs before its journey's first step. */
interface Precondition {
  readonly backend: BackendMode;
}

/**
 * The processes, ports, secrets, database and environment overlay one Playwright worker owns. Nothing starts before
 * the first {@link Stack.reset} or {@link Stack.restartBackend}: the MongoDB replica set and the dashboard then
 * start once, and the backend starts again on every reset and restart, on the same API port.
 */
export interface Stack {
  readonly apiUrl: string;
  readonly webUrl: string;
  /** The checkout, for the journeys that pack the module or read its files. */
  readonly repo: string;
  /** The overlay the running backend started with. */
  readonly env: Env;
  /**
   * Kills the backend without a grace period, since nothing reads its database again, points it at a new database
   * with an empty overlay, starts it, drops the previous database, registers the administrator through
   * `POST /api/onboarding/register` and logs it in.
   */
  reset(precondition: Precondition): Promise<Session>;
  /** Stops and starts the backend on the same database; `env` replaces the overlay, which stays as it is without one. */
  restartBackend(env?: Env): Promise<void>;
  /** Runs `use` on the database the backend reads, through a client of its own that closes after `use`. */
  withDatabase<T>(use: (database: Db) => Promise<T>): Promise<T>;
  /** Stops the MongoDB replica set and keeps its data; the backend keeps running and finds no database. */
  stopDatabase(): Promise<void>;
  /**
   * Starts the replica set {@link Stack.stopDatabase} stopped, on the same port and data; a start the node refuses
   * while it is still applying its configuration runs again, up to five times.
   */
  startDatabase(): Promise<void>;
  /** The log of the backend's latest start. */
  backendLog(): string;
  /** How a process of the stack stopped without being asked to, or `null` while every one runs. */
  lost(): string | null;
  /** Stops the backend, the dashboard and MongoDB; safe to call twice. */
  stop(): Promise<void>;
}

const E2E = import.meta.dirname;
const REPO = resolve(E2E, "..");
const PLAYGROUND = join(E2E, "playground");
const ENVIRONMENT = "docs";
/** The MongoDB release every stack runs. */
export const MONGO_VERSION = "8.0.8";
const READY_TIMEOUT_MS = 180_000;
const STOP_GRACE_MS = 10_000;
const POLL_MS = 250;
const RESTART_ATTEMPTS = 5;
const RESTART_RETRY_MS = 1_000;
const LOG_TAIL = 2_000;
const SECRET_BYTES = 32;
const PASSWORD_BYTES = 9;
const SECRET_NAMES = [
  "DMS_JWT_SECRET",
  "AUTH_JWT_SECRET",
  "DMS_BOOTSTRAP_SECRET",
  "DMS_HTML_RENDER_SECRET",
  "DMS_SESSION_SECRET",
  "DMS_SETUP_TOKEN",
];
const DROPPED_PREFIXES = [
  "ANTELOPEJS_",
  "npm_",
  "PNPM_",
  "DMS_",
  "MONGO_",
  "VERIFY_DATABASE_",
  "FORCE_COLOR",
];
const BACKEND_ARGS: Readonly<Record<BackendMode, readonly string[]>> = {
  production: ["project", "start", "-e", ENVIRONMENT, "--refresh-config"],
  dev: ["project", "dev", "-e", ENVIRONMENT],
};
const UNSAFE_PORTS = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666,
  6667, 6668, 6669, 6679, 6697, 10080,
]);
const FIRST_UNPRIVILEGED_PORT = 1024;
const LAST_PORT = 65_535;
const PORT_ATTEMPTS = 50;

/** A password the DMS policy accepts: an uppercase letter, a digit and one of `@$!%*?&`, at least eight characters. */
export function newPassword(): string {
  return `Vr1!${randomBytes(PASSWORD_BYTES).toString("base64url").replace(/[-_]/g, "x")}`;
}

/** A process of the stack in a process group of its own, so a stop ends `ajs` and everything it started. */
class Child {
  readonly #process: ChildProcess;
  #exit: string | null = null;
  #stopping = false;

  constructor(
    readonly name: string,
    readonly log: string,
    args: readonly string[],
    env: NodeJS.ProcessEnv,
  ) {
    const fd = openSync(log, "a");
    this.#process = spawn(process.execPath, args, {
      cwd: PLAYGROUND,
      env,
      detached: true,
      stdio: ["ignore", fd, fd],
    });
    closeSync(fd);
    this.#process.once("exit", (code, signal) => {
      this.#exit =
        signal === null ? `exit code ${String(code)}` : `signal ${signal}`;
    });
    this.#process.once("error", (error) => {
      this.#exit ??= `spawn failed: ${error.message}`;
    });
  }

  /** How it ended without a stop, or `null` while it runs or after a stop. */
  lost(): string | null {
    return this.#stopping || this.#exit === null
      ? null
      : `${this.name} ended by itself (${this.#exit})`;
  }

  /** Signals its whole group, synchronously, for the exit backstop. */
  kill(signal: NodeJS.Signals): void {
    const { pid } = this.#process;
    if (pid === undefined || !groupAlive(pid)) return;
    process.kill(-pid, signal);
  }

  /** SIGTERM to the group, SIGKILL after `graceMs`; resolves once no process of the group is left. */
  async stop(graceMs = STOP_GRACE_MS): Promise<void> {
    this.#stopping = true;
    const { pid } = this.#process;
    if (pid === undefined) return;
    this.kill("SIGTERM");
    const deadline = Date.now() + graceMs;
    while (groupAlive(pid) && Date.now() < deadline) await delay(POLL_MS);
    this.kill("SIGKILL");
    while (groupAlive(pid)) await delay(POLL_MS);
  }

  /** Resolves once `url` answers 2xx; throws with the log's tail when the process ends first or the timeout passes. */
  async ready(url: string): Promise<void> {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.#exit !== null)
        throw new Error(
          `${this.name} ended (${this.#exit}) before ${url} answered:\n${tail(this.log)}`,
        );
      if (await answers(url)) return;
      await delay(POLL_MS);
    }
    throw new Error(
      `${url} did not answer within ${READY_TIMEOUT_MS / 1000} s:\n${tail(this.log)}`,
    );
  }
}

function groupAlive(pid: number): boolean {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function answers(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    return response.ok;
  } catch {
    return false;
  }
}

function tail(log: string): string {
  return existsSync(log) ? readFileSync(log, "utf8").slice(-LOG_TAIL) : "";
}

function canListen(port: number): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen(port, "127.0.0.1", () => server.close(() => done(true)));
  });
}

function kernelPort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() =>
        address === null || isText(address)
          ? fail(new Error("the probe server has no TCP port"))
          : done(address.port),
      );
    });
  });
}

/**
 * A free port outside the kernel's ephemeral range, which no outgoing connection takes while the backend restarts,
 * so the API listens on its port again; a port the kernel hands out where the range is unknown or full.
 */
async function freePort(taken: readonly number[]): Promise<number> {
  const range = /^(\d+)\s+(\d+)/.exec(
    existsSync("/proc/sys/net/ipv4/ip_local_port_range")
      ? readFileSync("/proc/sys/net/ipv4/ip_local_port_range", "utf8")
      : "",
  );
  if (range !== null) {
    const below = Math.max(Number(range[1]) - FIRST_UNPRIVILEGED_PORT, 0);
    const above = Math.max(LAST_PORT - Number(range[2]), 0);
    for (
      let attempt = 0;
      attempt < PORT_ATTEMPTS && below + above > 0;
      attempt += 1
    ) {
      const index = randomInt(below + above);
      const port =
        index < below
          ? FIRST_UNPRIVILEGED_PORT + index
          : Number(range[2]) + 1 + index - below;
      if (
        !UNSAFE_PORTS.has(port) &&
        !taken.includes(port) &&
        (await canListen(port))
      )
        return port;
    }
  }
  return kernelPort();
}

function cli(packageName: string, script: string): string {
  const require = createRequire(join(PLAYGROUND, "package.json"));
  return join(dirname(require.resolve(`${packageName}/package.json`)), script);
}

function inheritedEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !DROPPED_PREFIXES.some((prefix) => key.startsWith(prefix)),
    ),
  );
}

const REQUEST_TIMEOUT_MS = 30_000;

/** Sends an HTTP JSON request to the backend and parses a JSON body when present. */
export async function send(
  url: string,
  request: { readonly method: string; readonly body?: unknown },
  token: string | undefined,
): Promise<Answer> {
  const headers = new Headers({ accept: "application/json" });
  if (request.body !== undefined)
    headers.set("content-type", "application/json");
  if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
  try {
    const response = await fetch(url, {
      method: request.method,
      headers,
      body:
        request.body === undefined ? undefined : JSON.stringify(request.body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const text = await response.text();
    try {
      const body: unknown = JSON.parse(text);
      return { status: response.status, body, error: null };
    } catch {
      return { status: response.status, body: text, error: null };
    }
  } catch (error) {
    const cause =
      error instanceof Error && error.cause !== undefined ? error.cause : error;
    return { status: null, body: null, error: String(cause) };
  }
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/** Whether a JSON answer holds an own `access_token` string, as `POST /api/auth/login` answers. */
export function hasAccessToken(
  value: unknown,
): value is { readonly access_token: string } {
  return (
    isObject(value) &&
    Object.hasOwn(value, "access_token") &&
    isText(Object.getOwnPropertyDescriptor(value, "access_token")?.value)
  );
}

class WorkerStack implements Stack {
  readonly repo = REPO;
  readonly apiUrl: string;
  readonly webUrl: string;
  readonly #apiPort: number;
  readonly #webPort: number;
  readonly #worker: number;
  readonly #logs: string;
  readonly #secrets: Env;
  readonly #backstop = (): void => {
    this.#backend?.kill("SIGKILL");
    this.#dashboard?.kill("SIGKILL");
  };
  #env: Env = {};
  #mode: BackendMode = "production";
  #database: string | undefined;
  #databases = 0;
  #starts = 0;
  #mongo: MongoMemoryReplSet | undefined;
  #backend: Child | undefined;
  #dashboard: Child | undefined;
  #stopped = false;

  constructor(worker: number, logs: string, ports: readonly [number, number]) {
    [this.#apiPort, this.#webPort] = ports;
    this.#worker = worker;
    this.#logs = logs;
    this.apiUrl = `http://127.0.0.1:${this.#apiPort}`;
    this.webUrl = `http://127.0.0.1:${this.#webPort}`;
    this.#secrets = Object.fromEntries(
      SECRET_NAMES.map((name) => [
        name,
        randomBytes(SECRET_BYTES).toString("hex"),
      ]),
    );
    mkdirSync(logs, { recursive: true });
    process.once("exit", this.#backstop);
  }

  get env(): Env {
    return this.#env;
  }

  async reset(precondition: Precondition): Promise<Session> {
    await this.#backend?.stop(0);
    const previous = this.#database;
    this.#database = this.#nextDatabase();
    this.#env = {};
    this.#mode = precondition.backend;
    await this.#start();
    if (previous !== undefined)
      await this.withDatabase((database) => database.dropDatabase(), previous);
    return this.#onboard();
  }

  async restartBackend(env?: Env): Promise<void> {
    await this.#backend?.stop();
    if (env !== undefined) this.#env = env;
    this.#database ??= this.#nextDatabase();
    await this.#start();
  }

  async withDatabase<T>(
    use: (database: Db) => Promise<T>,
    database = this.#database,
  ): Promise<T> {
    if (this.#mongo === undefined || database === undefined)
      throw new Error("no database yet: the journey has not started a backend");
    const client = new MongoClient(this.#mongo.getUri());
    try {
      return await use(client.db(database));
    } finally {
      await client.close();
    }
  }

  async stopDatabase(): Promise<void> {
    if (this.#mongo === undefined)
      throw new Error("no database yet: the journey has not started a backend");
    await this.#mongo.stop({ doCleanup: false, force: false });
  }

  async startDatabase(): Promise<void> {
    this.#refuseAfterStop();
    if (this.#mongo === undefined)
      throw new Error("no database yet: the journey has not started a backend");
    for (let attempt = 1; ; attempt += 1) {
      try {
        await this.#mongo.start();
        break;
      } catch (error) {
        if (attempt === RESTART_ATTEMPTS || this.#mongo.state !== "stopped")
          throw error;
        await delay(RESTART_RETRY_MS);
      }
    }
    await this.#mongo.waitUntilRunning();
  }

  backendLog(): string {
    return this.#backend === undefined
      ? ""
      : readFileSync(this.#backend.log, "utf8");
  }

  lost(): string | null {
    return this.#backend?.lost() ?? this.#dashboard?.lost() ?? null;
  }

  async stop(): Promise<void> {
    this.#stopped = true;
    await Promise.all([this.#backend?.stop(), this.#dashboard?.stop()]);
    await this.#mongo?.stop({ doCleanup: true, force: true });
    this.#mongo = undefined;
    process.off("exit", this.#backstop);
  }

  #nextDatabase(): string {
    this.#databases += 1;
    return `e2e_${this.#worker}_${this.#databases}`;
  }

  #refuseAfterStop(): void {
    if (this.#stopped)
      throw new Error("the stack stopped; nothing starts after a stop");
  }

  async #start(): Promise<void> {
    this.#refuseAfterStop();
    if (this.#mongo === undefined) {
      const mongo = await MongoMemoryReplSet.create({
        replSet: { count: 1 },
        binary: { version: MONGO_VERSION },
      });
      if (this.#stopped) await mongo.stop({ doCleanup: true, force: true });
      this.#refuseAfterStop();
      this.#mongo = mongo;
    } else if (this.#mongo.state === "stopped") {
      await this.startDatabase();
    }
    this.#starts += 1;
    const backend = new Child(
      "the backend",
      join(this.#logs, `backend-${this.#starts}.log`),
      [
        cli("@antelopejs/core", "dist/core/cli/index.js"),
        ...BACKEND_ARGS[this.#mode],
      ],
      this.#childEnv({ MONGO_DATABASE: this.#database ?? "", ...this.#env }),
    );
    this.#backend = backend;
    await backend.ready(`${this.apiUrl}/api/onboarding/informations`);
    this.#refuseAfterStop();
    if (this.#dashboard === undefined || this.#dashboard.lost() !== null) {
      this.#dashboard = new Child(
        "the dashboard",
        join(this.#logs, `dashboard-${this.#starts}.log`),
        [
          cli("@antelopejs/dms-frontend", "dist/index.js"),
          "start",
          "-e",
          ENVIRONMENT,
          "-b",
          this.apiUrl,
          "-p",
          String(this.#webPort),
        ],
        this.#childEnv({}),
      );
      await this.#dashboard.ready(`${this.webUrl}/dms-preview`);
    }
  }

  #childEnv(extra: Env): NodeJS.ProcessEnv {
    return {
      ...inheritedEnv(),
      CI: "1",
      NO_COLOR: "1",
      AJS_NO_UPDATE_CHECK: "1",
      NO_UPDATE_NOTIFIER: "1",
      DMS_PREBUILT: "1",
      PORT: String(this.#apiPort),
      DMS_CLIENT_BASE_URL: this.webUrl,
      DMS_API_BASE_URL: this.apiUrl,
      MONGO_URL: this.#mongo?.getUri() ?? "",
      ...this.#secrets,
      ...extra,
    };
  }

  async #onboard(): Promise<Session> {
    const password = newPassword();
    const email = `admin@verify.local`;
    const register = await send(
      `${this.apiUrl}/api/onboarding/register`,
      {
        method: "POST",
        body: {
          email,
          password,
          firstName: "Verify",
          lastName: "Admin",
          setupToken: this.#secrets.DMS_SETUP_TOKEN,
          platformName: `Verify ${this.#worker}`,
        },
      },
      undefined,
    );
    if (register.status !== 200)
      throw new Error(
        `POST /api/onboarding/register answered ${register.status}: ${register.error ?? JSON.stringify(register.body)}`,
      );
    const account = { email, password };
    const login = await send(
      `${this.apiUrl}/api/auth/login`,
      { method: "POST", body: { email, password } },
      undefined,
    );
    const token = hasAccessToken(login.body)
      ? login.body.access_token
      : undefined;
    if (login.status !== 200 || token === undefined)
      throw new Error(
        `the administrator's login answered ${login.status}: ${login.error ?? JSON.stringify(login.body)}`,
      );
    return { account, token };
  }
}

/** The stack of one worker: its ports and secrets are picked, nothing is started. */
export async function createStack(
  worker: number,
  logs: string,
): Promise<Stack> {
  const apiPort = await freePort([]);
  const webPort = await freePort([apiPort]);
  return new WorkerStack(worker, logs, [apiPort, webPort]);
}
