import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { version as DMS_VERSION } from "@antelopejs/dms/package.json";
import { version as DMS_AUTOMATION_VERSION } from "@antelopejs/dms-automation/package.json";
import { defineConfig } from "@antelopejs/interface-core/config";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import {
  CONFIG_WRITER_STUB,
  DMS_DATABASE_OVERRIDES,
  externalModules,
  externalModuleConfigs,
  MONGO_AUTH,
  rootUri,
  seedExternalDatabases,
} from "./externalDatabases";
import { OWN_DATABASE_NAME, OWN_DATABASE_URL_VARIABLE } from "./ownDatabase";
import { JWT_SECRET } from "./jwtSecret";
import { SCHEMA_LABELS } from "./schemaLabelConfig";

const API_PORT = 5023;
const HTML_RENDER_SECRET = "test-html-render-secret";
const MONGO_BINARY_VERSION = "8.0.8";
const DATABASE = "@antelopejs/interface-database";

let mongod: MongoMemoryReplSet;
let storageDir: string;

export default defineConfig({
  name: "dms-database-test",
  cacheFolder: ".antelope/cache",
  logging: {
    channelFilter: {
      "*": "warn",
    },
  },
  modules: {
    local: {
      source: {
        type: "local",
        path: ".",
        installCommand: process.env.DMS_PREBUILT ? [] : ["pnpm build"],
      },
      config: {
        schemaLabels: SCHEMA_LABELS,
        externalConnections: {
          ledger: { access: "read-write" },
          legacy: { access: "read" },
          blank: {},
        },
      },
      importOverrides: [...DMS_DATABASE_OVERRIDES, CONFIG_WRITER_STUB],
    },
    ...externalModules(),
    dms: {
      source: process.env.DMS_SOURCE
        ? {
            type: "local",
            path: process.env.DMS_SOURCE,
          }
        : {
            type: "package",
            package: "@antelopejs/dms",
            version: DMS_VERSION,
          },
      importOverrides: [{ interface: DATABASE, source: "mongodb" }],
      config: {
        /**
         * No frontend server runs here: the dashboard URL is the API, whose
         * paths the front proxy serves unchanged.
         */
        clientBaseUrl: `http://127.0.0.1:${API_PORT}`,
        auth: {
          jwtSecret: JWT_SECRET,
        },
        /**
         * Outside development, which the test run is not, dms 0.11 refuses
         * to start without a render secret of its own.
         */
        htmlRender: {
          serviceSecret: HTML_RENDER_SECRET,
        },
      },
    },
    mongodb: {
      source: { type: "local", path: "node_modules/@antelopejs/mongodb" },
    },
    "event-store-database": {
      source: {
        type: "local",
        path: "node_modules/@antelopejs/event-store-database",
      },
      importOverrides: [{ interface: DATABASE, source: "mongodb" }],
    },
    "dms-automation": {
      source: {
        type: "package",
        package: "@antelopejs/dms-automation",
        version: DMS_AUTOMATION_VERSION,
      },
    },
    "auth-jwt": {
      source: {
        type: "package",
        package: "@antelopejs/auth-jwt",
        version: "1.3.1",
      },
      config: {
        secret: JWT_SECRET,
      },
    },
    "file-storage-local": {
      source: {
        type: "package",
        package: "@antelopejs/file-storage-local",
        version: "0.3.1",
      },
    },
    nodemailer: {
      source: {
        type: "package",
        package: "@antelopejs/nodemailer",
        version: "0.0.17",
      },
      config: {
        host: "127.0.0.1",
        port: 0,
        secure: false,
        defaults: { from: "dms-database@test.local" },
      },
    },
    api: {
      source: {
        type: "package",
        package: "@antelopejs/api",
        version: "1.9.0",
      },
      config: {
        servers: [{ protocol: "http", host: "127.0.0.1", port: API_PORT }],
        publicBaseUrl: `http://127.0.0.1:${API_PORT}`,
      },
    },
  },
  test: {
    folder: "dist/test",
    async setup() {
      mongod = await MongoMemoryReplSet.create({
        replSet: { count: 1, auth: MONGO_AUTH },
        binary: { version: MONGO_BINARY_VERSION },
      });
      storageDir = await mkdtemp(join(tmpdir(), "dms-database-test-storage-"));
      await seedExternalDatabases(mongod.getUri());
      process.env[OWN_DATABASE_URL_VARIABLE] = rootUri(mongod.getUri());
      return {
        modules: {
          mongodb: {
            config: {
              url: rootUri(mongod.getUri()),
              database: OWN_DATABASE_NAME,
            },
          },
          ...externalModuleConfigs(mongod.getUri()),
          "file-storage-local": {
            config: {
              storagePath: storageDir,
              baseUrl: `http://127.0.0.1:${API_PORT}`,
              defaultVisibility: "private",
            },
          },
        },
      };
    },
    /** Swallows its own failure: ajs awaits it inside a `finally`, where a rejection would replace the run's outcome with a teardown stack. */
    async cleanup() {
      try {
        if (mongod) await mongod.stop();
      } catch (error) {
        console.warn("failed to stop the in-memory mongo", error);
      }
      try {
        if (storageDir) await rm(storageDir, { recursive: true, force: true });
      } catch (error) {
        console.warn("failed to remove the temporary storage", error);
      }
    },
  },
});
