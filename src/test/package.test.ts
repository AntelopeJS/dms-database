import { strict as assert } from "node:assert";
import { isJsonObjectValue, type JsonValue } from "../types/json";
import { isString } from "../utils/guards";
import { pick } from "./helpers/pick";
import {
  packedAmong,
  packModule,
  type PackedModule,
  repositoryJson,
  repositoryText,
} from "./helpers/repository";

const ENGLISH = "frontend-vue/i18n/locales/database-en-GB.json";
const FRENCH = "frontend-vue/i18n/locales/database-fr-FR.json";

function leafKeys(node: JsonValue, prefix = ""): string[] {
  if (!isJsonObjectValue(node)) return [prefix];
  return Object.entries(node)
    .flatMap(([key, value]) =>
      leafKeys(value, prefix ? `${prefix}.${key}` : key),
    )
    .sort();
}

function emptyTexts(locale: JsonValue, keys: readonly string[]): string[] {
  return keys.filter((key) => {
    const value = pick(locale, ...key.split("."));
    return !isString(value) || value.trim() === "";
  });
}

function packedPath(value: JsonValue | undefined): string {
  return isString(value) ? value.replace(/^\.\//, "") : "(not a path)";
}

function generatedTypes(): string {
  const script = pick(
    repositoryJson("frontend-vue/package.json"),
    "scripts",
    "types",
  );
  const folder = isString(script) ? /--out (\S+)/.exec(script)?.[1] : undefined;
  assert.ok(folder, "the types script of the layer names the folder it writes");
  return folder;
}

describe("Package", () => {
  describe("the tarball holds what its manifest names", () => {
    let packed: PackedModule;

    before(function () {
      this.timeout(120_000);
      packed = packModule();
    });

    it("packs every path the manifest points at", () => {
      const { files, manifest } = packed;
      const targets = [
        pick(manifest, "main"),
        pick(manifest, "types"),
        pick(manifest, "exports", ".", "types"),
        pick(manifest, "exports", ".", "default"),
        pick(manifest, "dmsFrontend"),
      ].map(packedPath);
      assert.deepEqual(
        targets.filter((target) => !files.includes(target)),
        [],
      );
    });

    it("ships the skill, the layer with both locales and its pages", () => {
      const { files, manifest } = packed;
      assert.deepEqual(pick(manifest, "antelopeJs", "skills"), ["./skills"]);
      const expected = [
        "skills/dms-database/SKILL.md",
        "skills/dms-database/cases.json",
        "frontend-vue/dms.frontend.ts",
        ENGLISH,
        FRENCH,
        "frontend-vue/app/components/DataBrowser.vue",
        "frontend-vue/app/components/QueryConsole.vue",
        "frontend-vue/app/components/SchemaDiagram.vue",
        "frontend-vue/app/components/TableInspector.vue",
        "frontend-vue/app/components/ConnectionStatus.vue",
      ];
      assert.deepEqual(
        expected.filter((file) => !files.includes(file)),
        [],
      );
    });

    it("leaves out the tests, the lockfile of the layer, the build info and the docs", () => {
      assert.deepEqual(
        packed.files.filter(
          (file) =>
            file.startsWith("dist/test/") ||
            file.startsWith("frontend-vue/tests/") ||
            file === "frontend-vue/vitest.config.ts" ||
            file === "frontend-vue/pnpm-lock.yaml" ||
            file.endsWith(".tsbuildinfo") ||
            file.startsWith("docs/"),
        ),
        [],
      );
    });

    it("leaves out the types a frontend lint writes, and the config that extends them", () => {
      const types = generatedTypes();
      assert.deepEqual(
        packedAmong([
          "frontend-vue/dms.frontend.ts",
          "frontend-vue/tsconfig.json",
          `${types}/tsconfig.json`,
          `${types}.next/tsconfig.json`,
          `${types}.previous/tsconfig.json`,
        ]),
        ["frontend-vue/dms.frontend.ts"],
      );
    }).timeout(120_000);
  });

  it("both locales hold the same texts, none empty", () => {
    const english = repositoryJson(ENGLISH);
    const french = repositoryJson(FRENCH);
    const englishKeys = leafKeys(english);
    const frenchKeys = leafKeys(french);
    assert.deepEqual(
      englishKeys.filter((key) => !frenchKeys.includes(key)),
      [],
    );
    assert.deepEqual(
      frenchKeys.filter((key) => !englishKeys.includes(key)),
      [],
    );
    assert.deepEqual(emptyTexts(english, englishKeys), []);
    assert.deepEqual(emptyTexts(french, frenchKeys), []);
  });

  it("the README compatibility table names each interface range and the layer pins one renderer minor", () => {
    const table = new Map(
      [
        ...repositoryText("README.md").matchAll(
          /^\| `(@antelopejs\/[^`]+)`\s*\| `([^`]+)`/gm,
        ),
      ].map((match) => [match[1] ?? "", match[2] ?? ""]),
    );
    const module = repositoryJson("package.json");
    const interfaces = ["dependencies", "optionalDependencies"]
      .map((field) => pick(module, field))
      .flatMap((ranges) =>
        ranges !== undefined && isJsonObjectValue(ranges)
          ? Object.entries(ranges)
          : [],
      )
      .filter(([name]) => name.startsWith("@antelopejs/interface-"));
    assert.ok(
      interfaces.length >= 7,
      interfaces.map(([name]) => name).join(", "),
    );
    for (const [name, range] of interfaces)
      assert.equal(table.get(name), range, name);
    const renderer = pick(
      repositoryJson("frontend-vue/package.json"),
      "engines",
      "@antelopejs/dms-frontend",
    );
    assert.ok(isString(renderer), "the layer's engines name the renderer");
    assert.match(renderer, /^>=\d+\.\d+\.\d+(?:-0)? <\d+\.\d+\.0$/);
  });
});
