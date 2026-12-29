import { REFUSALS, refuse } from "../service/refusals";
import { isNonEmptyString } from "./guards";

/** Refuses a request value that is not a non-empty string. */
export function assertNonEmptyString(value: unknown): asserts value is string {
  refuse(isNonEmptyString(value), REFUSALS.emptyValue);
}
