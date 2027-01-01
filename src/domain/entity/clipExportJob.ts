import { buildCsvText } from "../csv";
import { type DomainResult, succeed } from "../result";
import {
	type SubtitleLineError,
	type SubtitleLineInput,
	validateSubtitleLines,
} from "./clipSubtitle";
import type { ProcessingState } from "./processingState";

export type ClipExportFormat = "srt" | "csv";

export type ClipExportJob = {
	id: string;
	tenantId: string;
	sourceMediaId: string;
	clipCandidateIds: readonly string[];
	format: ClipExportFormat;
	status: ProcessingState;
	fileKey: string | null;
	fileName?: string;
};

export type ClipTableRow = {
	number: number;
	title: string;
	startSeconds: number;
	endSeconds: number;
	reason: string;
};

const pad = (value: number, width: number): string =>
	String(value).padStart(width, "0");

export const buildExportFileName = (input: {
	firstTitle: string;
	additionalCount: number;
	format: ClipExportFormat;
}): string => {
	const suffix =
		input.additionalCount > 0 ? ` ほか ${input.additionalCount} 件` : "";
	return `${input.firstTitle}${suffix}.${input.format}`;
};

export const formatClockTimestamp = (seconds: number): string => {
	const whole = Math.floor(seconds);
	return `${pad(Math.floor(whole / 3600), 2)}:${pad(Math.floor((whole % 3600) / 60), 2)}:${pad(whole % 60, 2)}`;
};

export const formatSrtTimestamp = (milliseconds: number): string => {
	const whole = Math.floor(milliseconds / 1000);
	return `${formatClockTimestamp(whole)},${pad(milliseconds % 1000, 3)}`;
};

// A blank line or a line break in a subtitle text would open another cue, so every run of line breaks becomes one space.
const lineBreakRun = /\s*[\r\n]+\s*/g;
export const singleLineSubtitleText = (text: string): string =>
	text.replace(lineBreakRun, " ");

export const buildSubtitleSrt = (
	lines: readonly SubtitleLineInput[],
): DomainResult<string, { errors: readonly SubtitleLineError[] }> => {
	const valid = validateSubtitleLines(lines);
	if (!valid.ok) {
		return valid;
	}
	const blocks = valid.value.map(
		(line, index) =>
			`${index + 1}\n${formatSrtTimestamp(line.startMs)} --> ${formatSrtTimestamp(line.endMs)}\n${singleLineSubtitleText(line.text)}`,
	);
	return succeed(blocks.length === 0 ? "" : `${blocks.join("\n\n")}\n`);
};

const spreadsheetFormulaPattern = /^[=+\-@\t\r]/;

export const neutralizeSpreadsheetFormula = (value: string): string => {
	return spreadsheetFormulaPattern.test(value) ? `'${value}` : value;
};

export const buildClipTableCsv = (rows: readonly ClipTableRow[]): string => {
	const header = ["No", "Title", "Start", "End", "Reason"];
	const body = rows.map((row) => [
		String(row.number),
		neutralizeSpreadsheetFormula(row.title),
		formatClockTimestamp(row.startSeconds),
		formatClockTimestamp(row.endSeconds),
		neutralizeSpreadsheetFormula(row.reason),
	]);
	return buildCsvText([header, ...body]);
};
