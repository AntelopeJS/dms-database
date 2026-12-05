import { strict as assert } from "node:assert";
import type { JsonSchema } from "@antelopejs/interface-dms-automation";
import { ACTIONS, DATA_NODES, TRIGGERS } from "../automation";
import { localeFiles, localeMessage } from "./helpers/locales";

/** Every title and hint a schema shows, with where it shows. */
function schemaTexts(
  where: string,
  schema: JsonSchema | undefined,
): { where: string; text: string }[] {
  if (schema === undefined) return [];
  const own = [schema.title, schema.description].flatMap((text) =>
    text === undefined ? [] : [{ where, text }],
  );
  const nested = Object.entries(schema.properties ?? {}).flatMap(
    ([name, property]) => schemaTexts(`${where}.${name}`, property),
  );
  return [...own, ...nested, ...schemaTexts(`${where}[]`, schema.items)];
}

const NODES = [...TRIGGERS, ...ACTIONS, ...DATA_NODES];

const TEXTS = NODES.flatMap((node) => [
  { where: `${node.id} name`, text: node.name },
  { where: `${node.id} description`, text: node.description ?? "" },
  ...schemaTexts(
    `${node.id} config`,
    "configSchema" in node ? node.configSchema : undefined,
  ),
  ...schemaTexts(
    `${node.id} input`,
    "inputSchema" in node ? node.inputSchema : undefined,
  ),
  ...schemaTexts(`${node.id} output`, node.outputSchema),
]);

describe("the automation nodes' texts", () => {
  it("are translation keys of the module's automation namespace, not English the editor shows untranslated", () => {
    assert.ok(TEXTS.length > NODES.length * 2, `${TEXTS.length} texts`);
    assert.deepEqual(
      TEXTS.filter(({ text }) => !text.startsWith("$dms_database.automation.")),
      [],
    );
  });

  it("each name a sentence every dashboard locale holds", () => {
    const files = localeFiles();
    assert.deepEqual(files, ["database-en-GB.json", "database-fr-FR.json"]);
    const missing = files.flatMap((file) =>
      TEXTS.filter(
        ({ text }) => localeMessage(file, text.slice(1)) === undefined,
      ).map(({ where, text }) => `${file}: ${where} ${text}`),
    );
    assert.deepEqual(missing, []);
  });
});
