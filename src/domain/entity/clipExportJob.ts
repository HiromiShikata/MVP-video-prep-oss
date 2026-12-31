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
	clipCandidateId: string | null;
	clipCandidateIds?: readonly string[];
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

const reservedFileNamePattern = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export const buildExportFileName = (input: {
	firstTitle: string;
	additionalCount: number;
	format: ClipExportFormat;
}): string => {
	const trimmedTitle = input.firstTitle.trim();
	const safeTitle = Array.from(trimmedTitle === "" ? "untitled" : trimmedTitle)
		.map((character) => {
			const codePoint = character.charCodeAt(0);
			return codePoint <= 0x1f ||
				codePoint === 0x7f ||
				/[\\/:*?"<>|]/.test(character)
				? "_"
				: character;
		})
		.join("");
	const truncatedTitle = Array.from(safeTitle).slice(0, 60).join("");
	const reservedSafeTitle = reservedFileNamePattern.test(truncatedTitle)
		? `_${truncatedTitle}`
		: truncatedTitle;
	const suffix =
		input.additionalCount > 0 ? ` ほか ${input.additionalCount} 件` : "";
	return `${reservedSafeTitle}${suffix}.${input.format}`;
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
