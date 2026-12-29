import { strict as assert } from "node:assert";
import { resolveSchemaLabel } from "../service/schemaLabels";

describe("schema label resolution", () => {
  it("prefers exact overrides over wildcard overrides and defaults", () => {
    const overrides = {
      "app-main": { label: "Main App", color: "primary" as const },
      "app-*": { label: "Wildcard App", color: "warning" as const },
      shop: { label: "Shop" },
    };
    assert.deepEqual(resolveSchemaLabel("app-main", overrides), {
      text: "Main App",
      color: "primary",
    });
    assert.deepEqual(resolveSchemaLabel("app-worker", overrides), {
      text: "Wildcard App",
      color: "warning",
    });
    assert.deepEqual(resolveSchemaLabel("shop", overrides), {
      text: "Shop",
      color: undefined,
    });
  });

  it("falls back to default patterns when no override matches and returns undefined for unknown schemas", () => {
    const overrides = { shop: { label: "Shop" } };
    assert.deepEqual(resolveSchemaLabel("prod_eu", overrides), {
      text: "Production",
      color: "success",
    });
    assert.equal(resolveSchemaLabel("warehouse", overrides), undefined);
    assert.equal(resolveSchemaLabel("warehouse"), undefined);
  });
});
