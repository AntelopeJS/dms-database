import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const PROBE = `
const { registerHooks } = require("node:module");
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@antelopejs/interface-dms-builder")) {
      throw new Error("Cannot find module '" + specifier + "'");
    }
    return next(specifier, context);
  },
});
require(process.argv[1]);
`;

describe("loading without the optional DMS builder", () => {
  it("loads the connection service when the package is not installed", () => {
    const built = join(process.cwd(), "dist", "service", "connectionState.js");
    assert.doesNotThrow(() =>
      execFileSync(process.execPath, ["-e", PROBE, built], { stdio: "pipe" }),
    );
  });
});
