import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { isJsonValue, type JsonValue } from "../../types/json";
import { isRecord, isString } from "../../utils/guards";

/** The root of the checkout the test build runs from. */
export const REPOSITORY = resolve(__dirname, "..", "..", "..");

/** What `npm pack` would publish: the paths in the tarball and its manifest. */
export interface PackedModule {
  readonly files: readonly string[];
  readonly manifest: JsonValue;
}

function parseJson(source: string, origin: string): JsonValue {
  const value: unknown = JSON.parse(source);
  if (!isJsonValue(value)) throw new Error(`${origin} holds no JSON value`);
  return value;
}

/**
 * The text of a file of the checkout.
 *
 * @param file The path from the repository root
 */
export function repositoryText(file: string): string {
  return readFileSync(join(REPOSITORY, file), "utf8");
}

/**
 * The parsed JSON of a file of the checkout.
 *
 * @param file The path from the repository root
 */
export function repositoryJson(file: string): JsonValue {
  return parseJson(repositoryText(file), file);
}

function packedFiles(directory: string): string[] {
  const report = parseJson(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: directory,
      encoding: "utf8",
      shell: process.platform === "win32",
    }),
    "npm pack --json",
  );
  const entry = Array.isArray(report) ? report.at(0) : undefined;
  const listed = isRecord(entry) ? entry["files"] : undefined;
  return (Array.isArray(listed) ? listed : []).flatMap((file) =>
    isRecord(file) && isString(file["path"]) ? [file["path"]] : [],
  );
}

/** What `npm pack` would put in the tarball, listed without writing it, and the manifest it packs. */
export function packModule(): PackedModule {
  return {
    files: packedFiles(REPOSITORY),
    manifest: repositoryJson("package.json"),
  };
}

/**
 * The files `npm pack` would keep, with this module's manifest, of a folder that holds only them.
 *
 * @param files The paths of the files, from the root of the folder
 */
export function packedAmong(files: readonly string[]): string[] {
  const folder = mkdtempSync(join(tmpdir(), "dms-database-pack-"));
  try {
    cpSync(join(REPOSITORY, "package.json"), join(folder, "package.json"));
    for (const file of files) {
      mkdirSync(join(folder, dirname(file)), { recursive: true });
      writeFileSync(join(folder, file), "");
    }
    const packed = packedFiles(folder);
    return files.filter((file) => packed.includes(file));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
