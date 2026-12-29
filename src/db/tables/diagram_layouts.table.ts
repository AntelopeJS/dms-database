import {
  Field,
  RegisterTable,
  Table,
} from "@antelopejs/interface-database-decorators";
import { SCHEMA_NAME } from "../../types/constants";

export const diagramLayoutsTableName = "diagram_layouts";

@RegisterTable(diagramLayoutsTableName, SCHEMA_NAME)
export class DiagramLayout extends Table {
  /** JSON-stringified Record<tableName, { x: number; y: number }> */
  @Field("string")
  declare positions: string;
}
