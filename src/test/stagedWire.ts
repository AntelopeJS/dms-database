import { CROSS_INSTANCE, IsStagedObject } from "@antelopejs/interface-database";
import type { StagedObject } from "@antelopejs/interface-database/common";
import { CROSS_INSTANCE_SENTINEL } from "../types/constants";
import { isJsonObject, type JsonObject } from "../types/json";

/**
 * The wire form of a staged query, as the console sends it: every staged
 * value nested in a stage (a filter's predicate, say) is encoded too, and the
 * whole travels as JSON.
 */
export function encode(staged: StagedObject): JsonObject {
  const wire: unknown = JSON.parse(
    JSON.stringify(staged, (_key, raw) => {
      const value: unknown = raw;
      if (value === CROSS_INSTANCE) return CROSS_INSTANCE_SENTINEL;
      if (IsStagedObject(value)) {
        return { __cls: value.constructor.name, stages: value.build() };
      }
      return value;
    }),
  );
  if (!isJsonObject(wire))
    throw new Error("a staged query encodes to an object");
  return wire;
}
