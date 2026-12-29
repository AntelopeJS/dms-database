import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type HTTPResult, IsHTTPResult } from "@antelopejs/interface-api";
import { isJsonObject, type JsonObject } from "../types/json";
import { isRecord, isString } from "../utils/guards";

/** The dashboard's English locale, shipped in the package beside `dist`. */
const ENGLISH_LOCALE = join(
  __dirname,
  "../../frontend-vue/i18n/locales/database-en-GB.json",
);

let english: unknown;

function englishSentence(key: string): string | undefined {
  english ??= JSON.parse(readFileSync(ENGLISH_LOCALE, "utf8"));
  let node: unknown = english;
  for (const part of key.slice(1).split(".")) {
    if (!isRecord(node) || !Object.hasOwn(node, part)) return undefined;
    node = node[part];
  }
  return isString(node) ? node : undefined;
}

/**
 * A refusal's message as a run shows it: a `$dms_database.` translation key
 * becomes its English sentence, with each `{param}` filled from the
 * refusal's params; any other message stays as is.
 */
function readable(message: string, params: JsonObject): string {
  if (!message.startsWith("$dms_database.")) return message;
  const sentence = englishSentence(message);
  if (sentence === undefined) return message;
  return sentence.replaceAll(/\{(\w+)\}/g, (placeholder, name: string) => {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    return isString(value) ? value : placeholder;
  });
}

function refusalMessage(refusal: HTTPResult): string {
  const body = refusal.getBody();
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return body;
  }
  if (!isRecord(parsed) || !isString(parsed.message)) return body;
  return readable(
    parsed.message,
    isJsonObject(parsed.params) ? parsed.params : {},
  );
}

/**
 * Runs a step's work, rethrowing a service's refusal as an `Error` with the
 * refusal's message, which a run records as is. A refusal the dashboard
 * translates reads as its English sentence.
 *
 * @param work The step's work
 * @returns What the work resolved with
 */
export async function asStep<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (IsHTTPResult(error)) throw new Error(refusalMessage(error));
    throw error;
  }
}
