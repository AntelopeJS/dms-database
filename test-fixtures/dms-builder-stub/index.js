"use strict";

const { ImplementInterface } = require("@antelopejs/interface-core");

/**
 * The calls this stub received, which the tests read under this key.
 *
 * @type {unknown[]}
 */
const calls = [];
Reflect.set(
  globalThis,
  Symbol.for("dms-database-test:configure-module"),
  calls,
);

/**
 * Whether a value is a non-null object.
 *
 * @param {unknown} value The value
 * @returns {value is Record<string, unknown>} Whether it is one
 */
function isRecord(value) {
  return typeof value === "object" && value !== null;
}

/**
 * Whether a value is an object holding exactly the given keys.
 *
 * @param {unknown} value The value
 * @param {string[]} keys The keys it must hold, and only them
 * @returns {value is Record<string, unknown>} Whether it holds them
 */
function hasExactly(value, keys) {
  return (
    isRecord(value) &&
    Object.keys(value).sort().join() === [...keys].sort().join()
  );
}

/**
 * Whether an entry holds only `config.externalConnections`, each connection
 * with no setting or only an `access`. Like the DMS's `ConfigureModule`, it
 * takes any `access` value: only the builder's MCP tool refuses one.
 *
 * @param {unknown} entry The module entry to merge
 * @returns {boolean} Whether dms-database could have written it
 */
function isAccessEntry(entry) {
  if (!hasExactly(entry, ["config"])) return false;
  const config = entry.config;
  if (!hasExactly(config, ["externalConnections"])) return false;
  const connections = config.externalConnections;
  if (!isRecord(connections)) return false;
  return Object.values(connections).every(
    (settings) => hasExactly(settings, []) || hasExactly(settings, ["access"]),
  );
}

/**
 * The answers the tests queue for the next calls, read under this key: a builder error to refuse
 * with, or `"absent"` to reject as a call no builder answers.
 *
 * @type {(import("@antelopejs/interface-dms-builder").BuilderError | "absent")[]}
 */
const answers = [];
Reflect.set(
  globalThis,
  Symbol.for("dms-database-test:configure-module-answers"),
  answers,
);

/**
 * Records the call, and answers the result the tests queued, else the one the DMS's writer would.
 *
 * @param {string} id The module entry
 * @param {unknown} entry What to merge into it
 * @returns {Promise<import("@antelopejs/interface-dms-builder").OpResult<import("@antelopejs/interface-dms-builder").ProjectConfigResult>>} The answer
 */
async function ConfigureModule(id, entry) {
  calls.push({ id, entry });
  const answer = answers.shift();
  if (answer === "absent") {
    throw new Error("No implementation of interface-dms-builder");
  }
  if (answer !== undefined) {
    return { ok: false, error: answer };
  }
  if (!isAccessEntry(entry)) {
    return {
      ok: false,
      error: {
        code: "invalid_config",
        issues: [{ pointer: "", message: "unexpected entry" }],
      },
    };
  }
  return { ok: true, data: { files: ["antelope.config.ts"] }, changes: [] };
}

/**
 * Answers the other project operations as the DMS's writer would refuse them.
 *
 * @returns {Promise<{ ok: false, error: { code: "unsupported", detail: string } }>} The refusal
 */
async function unsupported() {
  return { ok: false, error: { code: "unsupported", detail: "stub" } };
}

function construct() {
  ImplementInterface(require("@antelopejs/interface-dms-builder/project"), {
    ConfigureProject: unsupported,
    AddModule: unsupported,
    ConfigureModule,
    CreateLocalModule: unsupported,
  });
}

module.exports = { construct };
