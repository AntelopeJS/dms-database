import { BasicDataModel } from "@antelopejs/interface-database-decorators";
import { MAX_HISTORY_PER_USER } from "../../types/constants";
import type { PaginatedResult } from "../../types/responses";
import {
  QueryHistoryRow,
  queryHistoryTableName,
} from "../tables/query_history.table";

export class QueryHistoryModel extends BasicDataModel(
  QueryHistoryRow,
  queryHistoryTableName,
) {
  /** Deletes the runs of one user older than their newest {@link MAX_HISTORY_PER_USER}. */
  async prune(userId: string): Promise<void> {
    const overflow = await this.table
      .filter((d) => d.key("userId").eq(userId))
      .orderBy("executedAt", "desc")
      .slice(MAX_HISTORY_PER_USER)
      .run();

    for (const row of overflow) {
      await this.delete(row._id);
    }
  }

  /** Forgets every run of one user. */
  async clearForUser(userId: string): Promise<void> {
    await this.table
      .filter((d) => d.key("userId").eq(userId))
      .delete()
      .run();
  }

  async listForUser(
    userId: string,
    limit: number,
    offset: number,
  ): Promise<PaginatedResult<QueryHistoryRow>> {
    const baseFilter = this.table.filter((d) => d.key("userId").eq(userId));

    const [total, items] = await Promise.all([
      baseFilter.count().run(),
      baseFilter.orderBy("executedAt", "desc").slice(offset, limit).run(),
    ]);

    return { items, total };
  }
}
