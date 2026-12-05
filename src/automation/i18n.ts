/** A translation key of the automation editor, held by the dashboard's locales under `dms_database.automation`. */
export type AutomationText = `$dms_database.automation.${string}`;

/** The texts of one node type, e.g. `actions.getRow`. */
export type NodeTexts = `${"triggers" | "actions" | "data"}.${string}`;

const NAMESPACE = "$dms_database.automation";

/**
 * The key of a node type's name or description.
 *
 * @param node The node's texts
 * @param text Which text
 * @returns The key
 */
export function nodeText(
  node: NodeTexts,
  text: "name" | "description",
): AutomationText {
  return `${NAMESPACE}.${node}.${text}`;
}

/**
 * The key of the hint under one of a node's input or config fields.
 *
 * @param node The node's texts
 * @param field The field
 * @returns The key
 */
export function fieldHint(node: NodeTexts, field: string): AutomationText {
  return `${NAMESPACE}.${node}.fields.${field}`;
}

/**
 * The key of the hint under one of a node's outputs.
 *
 * @param node The node's texts
 * @param output The output
 * @returns The key
 */
export function outputHint(node: NodeTexts, output: string): AutomationText {
  return `${NAMESPACE}.${node}.outputs.${output}`;
}

/**
 * The key of a field's title, shared by every node with a field of that name.
 *
 * @param field The field
 * @returns The key
 */
export function fieldTitle(field: string): AutomationText {
  return `${NAMESPACE}.fields.${field}`;
}
