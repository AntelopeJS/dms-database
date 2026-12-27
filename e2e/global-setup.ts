import { MongoBinary } from "mongodb-memory-server-core";
import { MONGO_VERSION } from "./stack.ts";

/** Downloads the MongoDB binary once before the workers start: two workers that download it together fail on its lock. */
export default async function globalSetup(): Promise<void> {
  await MongoBinary.getPath({ version: MONGO_VERSION });
}
