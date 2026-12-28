import { eachFilter, restored, slash } from "./parts/schema-filters-ui.mjs";
import { columnsOfTags, sorting } from "./parts/schema-list-ui.mjs";
import { resizing, stepping } from "./parts/schema-inspector.mjs";
import { factsAndColumns, indexesAndRelations, sampleRow } from "./parts/schema-tabs.mjs";
import { modifierJourneys } from "./parts/schema-modifiers.mjs";
import { actions } from "./parts/schema-actions.mjs";

/** The Schemas page: its tables, filters, sorting, inspector and the routes behind them. */
export const journeys = [eachFilter, restored, slash, sorting, columnsOfTags, stepping, resizing, factsAndColumns, indexesAndRelations, sampleRow, actions, ...modifierJourneys];
