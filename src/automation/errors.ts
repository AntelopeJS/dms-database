import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type HTTPResult, IsHTTPResult } from "@antelopejs/interface-api";
import { isRecord, isString } from "../utils/guards";

/** The dashboard's English locale, shipped in the package beside `dist`. */
const ENGLISH_LOCALE = join(
  __dirname,
  "../../frontend-vue/i18n/locales/database-en-GB.json",
);

/** A locale file: sentences under nested keys. */
interface Messages {
  readonly [key: string]: string | Messages;
}

function isMessages(value: unknown): value is Messages {
  return (
    isRecord(value) &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => isString(entry) || isMessages(entry))
  );
}

let english: Messages | undefined;

function englishMessages(): Messages {
  if (english === undefined) {
    const parsed: unknown = JSON.parse(readFileSync(ENGLISH_LOCALE, "utf8"));
    english = isMessages(parsed) ? parsed : {};
  }
  return english;
}

function englishSentence(key: string): string | undefined {
  let node: string | Messages = englishMessages();
  for (const part of key.slice(1).split(".")) {
    if (isString(node) || !Object.hasOwn(node, part)) return undefined;
    node = node[part];
  }
  return isString(node) ? node : undefined;
}

/** A refusal's body: its message and the values its sentence names. */
interface RefusalBody {
  readonly message: string;
  readonly params: ReadonlyMap<string, string>;
}

function parseRefusalBody(body: string): RefusalBody | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (isString(parsed)) return { message: parsed, params: new Map() };
  if (!isRecord(parsed) || !isString(parsed.message)) return undefined;
  const params = isRecord(parsed.params) ? parsed.params : {};
  return {
    message: parsed.message,
    params: new Map(
      Object.entries(params).flatMap(([name, value]) =>
        isString(value) ? [[name, value]] : [],
      ),
    ),
  };
}

/**
 * A refusal's message as a run shows it: a `$dms_database.` translation key
 * becomes its English sentence, with each `{param}` filled from the
 * refusal's params and each literal such as `{'@'}` unescaped; any other
 * message stays as is.
 */
function readable(
  message: string,
  params: ReadonlyMap<string, string>,
): string {
  if (!message.startsWith("$dms_database.")) return message;
  const sentence = englishSentence(message);
  if (sentence === undefined) return message;
  return sentence
    .replaceAll(
      /\{(\w+)\}/g,
      (placeholder, name: string) => params.get(name) ?? placeholder,
    )
    .replaceAll(/\{'([^']*)'\}/g, "$1");
}

function refusalMessage(refusal: HTTPResult): string {
  const body = refusal.getBody();
  const parsed = parseRefusalBody(body);
  if (parsed) return readable(parsed.message, parsed.params);
  return body || `Refused with status ${refusal.getStatus()}`;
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
