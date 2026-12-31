export type CsvRecord = {
	lineNumber: number;
	cells: readonly string[];
};

export const parseCsv = (text: string): readonly CsvRecord[] => {
	const records: CsvRecord[] = [];
	let cells: string[] = [];
	let cell = "";
	let inQuotes = false;
	let lineNumber = 1;
	let recordLine = 1;
	let index = 0;
	const endCell = () => {
		cells.push(cell);
		cell = "";
	};
	const endRecord = () => {
		endCell();
		records.push({ lineNumber: recordLine, cells });
		cells = [];
	};
	while (index < text.length) {
		const char = text[index];
		if (inQuotes) {
			if (char === '"' && text[index + 1] === '"') {
				cell += '"';
				index += 2;
				continue;
			}
			if (char === '"') {
				inQuotes = false;
			} else {
				if (char === "\n") {
					lineNumber += 1;
				}
				cell += char;
			}
		} else if (char === '"') {
			inQuotes = true;
		} else if (char === ",") {
			endCell();
		} else if (char === "\r" && text[index + 1] === "\n") {
			index += 1;
			endRecord();
			lineNumber += 1;
			recordLine = lineNumber;
		} else if (char === "\n") {
			endRecord();
			lineNumber += 1;
			recordLine = lineNumber;
		} else {
			cell += char;
		}
		index += 1;
	}
	if (cell !== "" || cells.length > 0) {
		endRecord();
	}
	return records.filter(
		(record) => !(record.cells.length === 1 && record.cells[0] === ""),
	);
};

const needsQuoting = (value: string): boolean => /[",\r\n]/.test(value);

export const escapeCsvCell = (value: string): string =>
	needsQuoting(value) ? `"${value.replaceAll('"', '""')}"` : value;

export const buildCsvText = (rows: readonly (readonly string[])[]): string =>
	rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
