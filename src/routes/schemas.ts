import { Controller, Get, Parameter } from "@antelopejs/interface-api";
import { AuthOwnerOnly, AuthRawUser } from "@antelopejs/interface-dms/auth";
import type { User } from "@antelopejs/interface-dms/auth/db";
import { resolveReadDatabase } from "../service/connectionState";
import { listSchemaSummariesWithStats } from "../service/introspect";
import { isNonEmptyString } from "../utils/guards";

@AuthOwnerOnly()
export class DatabaseSchemasController extends Controller(
  "/api/database/schemas",
) {
  /**
   * The schemas of the database the user browses, or of the connection the
   * request names with `connection`.
   */
  @Get("/")
  async list(
    @AuthRawUser() user: User,
    @Parameter("connection", "query") connection?: unknown,
  ) {
    const db = await resolveReadDatabase(
      user._id,
      isNonEmptyString(connection) ? connection : undefined,
    );
    return { schemas: await listSchemaSummariesWithStats(db) };
  }
}
