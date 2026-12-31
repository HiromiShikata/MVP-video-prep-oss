/** The text of a table cell that holds no value. */
export const EMPTY_CELL_LABEL = "—";

/** Joins the names of a list for one table cell, or shows the empty label. */
export const listCellText = (values: ReadonlyArray<string>): string =>
	values.length === 0 ? EMPTY_CELL_LABEL : values.join("、");
