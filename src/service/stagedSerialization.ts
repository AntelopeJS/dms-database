import {
  CROSS_INSTANCE,
  Datum,
  Query,
  Schema,
  SchemaInstance,
  Selection,
  SingleSelection,
  Stream,
  Table,
  ValueProxy,
} from "@antelopejs/interface-database";
import {
  IsStagedObject,
  StagedObject,
} from "@antelopejs/interface-database/common";
import { CROSS_INSTANCE_SENTINEL } from "../types/constants";
import {
  isJsonObjectValue,
  type JsonObject,
  type JsonValue,
} from "../types/json";

const STAGED_CLASSES = new Map<string, new (...args: never[]) => StagedObject>([
  ["Schema", Schema],
  ["SchemaInstance", SchemaInstance],
  ["Table", Table],
  ["Selection", Selection],
  ["SingleSelection", SingleSelection],
  ["Stream", Stream],
  ["Datum", Datum],
  ["Query", Query],
  ["ValueProxy", ValueProxy],
]);

/** What a query body decodes to: its JSON, with staged values rebuilt. */
export type Decoded =
  | string
  | number
  | boolean
  | null
  | undefined
  | typeof CROSS_INSTANCE
  | StagedObject
  | Decoded[]
  | { [key: string]: Decoded };

interface SerializedStage extends JsonObject {
  stage: string;
  args: JsonValue[];
}

interface SerializedStaged extends JsonObject {
  __cls: string;
  stages: SerializedStage[];
}

/** A query body the server refuses to decode: the route answers 400. */
export class StagedDecodeError extends Error {}

function isSerializedStage(
  stage: JsonValue | undefined,
): stage is SerializedStage {
  return (
    stage !== undefined &&
    isJsonObjectValue(stage) &&
    typeof stage.stage === "string" &&
    stage.stage !== "" &&
    Array.isArray(stage.args)
  );
}

function isSerializedStaged(
  value: JsonValue | undefined,
): value is SerializedStaged {
  return (
    value !== undefined &&
    isJsonObjectValue(value) &&
    typeof value.__cls === "string" &&
    STAGED_CLASSES.has(value.__cls) &&
    Array.isArray(value.stages) &&
    value.stages.every(isSerializedStage)
  );
}

/**
 * An object carrying the keys of a staged value is one, or a forgery: decoded
 * as a plain object, a malformed predicate would reach the driver as an
 * always-true expression, and `filter(...).delete()` would empty the table.
 */
function looksStaged(value: JsonObject): boolean {
  return Object.hasOwn(value, "__cls") || Object.hasOwn(value, "stages");
}

export function decodeStaged(value: JsonValue | undefined): Decoded {
  if (value === null || value === undefined) return value;
  if (value === CROSS_INSTANCE_SENTINEL) return CROSS_INSTANCE;
  if (Array.isArray(value)) return value.map(decodeStaged);
  if (!isJsonObjectValue(value)) return value;

  if (isSerializedStaged(value)) {
    const cls = STAGED_CLASSES.get(value.__cls);
    const instance = value.stages
      .map(decodeStage)
      .reduce<unknown>(
        (previous, stage) =>
          Reflect.construct(StagedObject, [stage, previous], cls),
        undefined,
      );
    if (!IsStagedObject(instance)) {
      throw new StagedDecodeError("Malformed query: invalid staged value");
    }
    return instance;
  }
  if (looksStaged(value)) {
    throw new StagedDecodeError("Malformed query: invalid staged value");
  }

  const out: { [key: string]: Decoded } = {};
  for (const [key, v] of Object.entries(value)) {
    out[key] = decodeStaged(v);
  }
  return out;
}

/** Whether a function body is a constant: anything but an object or an array. */
function isConstantBody(body: JsonValue | undefined): boolean {
  return (
    body === undefined ||
    body === null ||
    !(Array.isArray(body) || isJsonObjectValue(body))
  );
}

/**
 * Whether a function body is a value a row can hold: a staged value, a
 * constant, or a record or a list of these. A name that starts with `$` is not
 * a field name.
 */
function isRowValue(body: JsonValue | undefined): boolean {
  if (isConstantBody(body) || isSerializedStaged(body)) return true;
  if (Array.isArray(body)) return body.every(isRowValue);
  return (
    body !== undefined &&
    isJsonObjectValue(body) &&
    !looksStaged(body) &&
    Object.entries(body).every(
      ([name, value]) => !name.startsWith("$") && isRowValue(value),
    )
  );
}

const MAPPER_POSITIONS = new Map([
  ["map", 0],
  ["arr_map", 0],
  ["group", 0],
  ["update", 0],
  ["join", 2],
]);

/**
 * A function argument (a filter's predicate, a map's projection) travels as
 * `{ stage: "func", args: [argIds, body] }`; its body is what the driver
 * compiles. A predicate must be a staged value or a constant: the driver
 * reads any record as true.
 */
function decodeStageArg(arg: JsonValue, isMapper: boolean): Decoded {
  if (!isJsonObjectValue(arg) || arg.stage !== "func") return decodeStaged(arg);
  const [argIds, body] = Array.isArray(arg.args) ? arg.args : [];
  const isBody = isMapper
    ? isRowValue(body)
    : isConstantBody(body) || isSerializedStaged(body);
  if (!Array.isArray(argIds) || !isBody) {
    throw new StagedDecodeError("Malformed query: invalid function body");
  }
  return { stage: "func", args: [argIds, decodeStaged(body)] };
}

/** A stage as the console sent it, decoded; the driver checks its name, options and arguments. */
interface DecodedStage {
  stage: string;
  options?: Decoded;
  args: Decoded[];
}

function decodeStage(stage: SerializedStage): DecodedStage {
  const decoded: DecodedStage = {
    stage: stage.stage,
    args: stage.args.map((arg, position) =>
      decodeStageArg(arg, MAPPER_POSITIONS.get(stage.stage) === position),
    ),
  };
  if (stage.options !== undefined)
    decoded.options = decodeStaged(stage.options);
  return decoded;
}
