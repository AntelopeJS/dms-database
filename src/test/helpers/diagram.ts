import { GetModel } from "@antelopejs/interface-database-decorators";
import { DiagramLayoutModel, DiagramNoteModel } from "../../db";

/** Deletes the saved diagram layout and notes of `schemaName` on `connection`. */
export async function clearDiagram(
  connection: string,
  schemaName: string,
): Promise<void> {
  const layouts = GetModel(DiagramLayoutModel);
  const notes = GetModel(DiagramNoteModel);
  const layout = await layouts.getFor(connection, schemaName);
  if (layout) await layouts.delete(layout._id);
  for (const note of await notes.listFor(connection, schemaName)) {
    await notes.delete(note._id);
  }
}
