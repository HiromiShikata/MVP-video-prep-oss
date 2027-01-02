export const EMPTY_CELL_LABEL = "—";

export const listCellText = (values: ReadonlyArray<string>): string =>
	values.length === 0 ? EMPTY_CELL_LABEL : values.join("、");
