import { BasicDataModel } from "@antelopejs/interface-database-decorators";
import {
  SavedQueryRow,
  savedQueriesTableName,
} from "../tables/saved_queries.table";

export class SavedQueryModel extends BasicDataModel(
  SavedQueryRow,
  savedQueriesTableName,
) {
  async listForUser(userId: string): Promise<SavedQueryRow[]> {
    return this.table
      .filter((d) => d.key("userId").eq(userId))
      .orderBy("createdAt", "desc")
      .run();
  }

  /** Forgets every saved query of one user, the shared ones included. */
  async clearForUser(userId: string): Promise<void> {
    await this.table
      .filter((d) => d.key("userId").eq(userId))
      .delete()
      .run();
  }

  async listShared(): Promise<SavedQueryRow[]> {
    return this.table
      .filter((d) => d.key("shared").eq(true))
      .orderBy("createdAt", "desc")
      .run();
  }
}
