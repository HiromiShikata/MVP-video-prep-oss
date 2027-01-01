import {
	type SubtitleLineError,
	type SubtitleLineInput,
	validateSubtitleLines,
} from "../../../../../src/domain/entity/clipSubtitle";
import type { ClipSubtitleLine } from "../../../../../src/domain/entity/clipSubtitle";
import {
	formatSubtitleTime,
	parseSubtitleMilliseconds,
} from "../../../format/timecode";

/** One subtitle line as the user edits it: times and text as typed. */
export type EditableSubtitleLine = {
	key: string;
	startText: string;
	endText: string;
	text: string;
};

export type SubtitleLineField = "startText" | "endText" | "text";

export const toEditableSubtitleLines = (
	lines: ReadonlyArray<ClipSubtitleLine>,
): ReadonlyArray<EditableSubtitleLine> =>
	lines.map((line) => ({
		key: line.id,
		startText: formatSubtitleTime(line.startMs),
		endText: formatSubtitleTime(line.endMs),
		text: line.text,
	}));

/** Appends an empty line that starts where the last one ends. */
export const addSubtitleLine = (
	lines: ReadonlyArray<EditableSubtitleLine>,
): ReadonlyArray<EditableSubtitleLine> => {
	const last = lines[lines.length - 1];
	return [
		...lines,
		{
			key: crypto.randomUUID(),
			startText: last === undefined ? "00:00:00,000" : last.endText,
			endText: last === undefined ? "00:00:02,000" : last.endText,
			text: "",
		},
	];
};

/** A subtitle keeps one line of text: a line break from typing or pasting is removed. */
export const toSingleLineText = (typed: string): string =>
	typed.replace(/\r?\n/g, "");

export const removeSubtitleLine = (
	lines: ReadonlyArray<EditableSubtitleLine>,
	index: number,
): ReadonlyArray<EditableSubtitleLine> =>
	lines.filter((_, position) => position !== index);

export const updateSubtitleLine = (
	lines: ReadonlyArray<EditableSubtitleLine>,
	index: number,
	field: SubtitleLineField,
	value: string,
): ReadonlyArray<EditableSubtitleLine> =>
	lines.map((line, position) =>
		position === index ? { ...line, [field]: value } : line,
	);

const reasonMessage: Record<SubtitleLineError["reason"], string> = {
	start_negative: "開始は 0 秒以上にします。",
	end_not_after_start: "終了は開始より後にします。",
	text_empty: "文字を入力します。",
	out_of_order: "開始が前の行より前にあります。",
	overlap: "前の行と時間が重なっています。",
	not_finite: "時間は数字で入力します。",
};

export type SubtitleLinesParseResult =
	| { ok: true; lines: ReadonlyArray<SubtitleLineInput> }
	| { ok: false; errors: Readonly<Record<number, string>> };

/**
 * Turns the typed lines into the input the domain accepts. Each error is keyed
 * by the zero-based index of the line it belongs to.
 */
export const parseEditableSubtitleLines = (
	lines: ReadonlyArray<EditableSubtitleLine>,
): SubtitleLinesParseResult => {
	const errors: Record<number, string> = {};
	const parsed = lines.map((line, index): SubtitleLineInput | null => {
		const startMs = parseSubtitleMilliseconds(line.startText);
		const endMs = parseSubtitleMilliseconds(line.endText);
		if (startMs === null || endMs === null) {
			errors[index] = "時刻は 00:00:00,000 の形で入力します。";
			return null;
		}
		return { startMs, endMs, text: line.text };
	});
	const complete = parsed.filter(
		(line): line is SubtitleLineInput => line !== null,
	);
	if (complete.length !== parsed.length) {
		return { ok: false, errors };
	}
	const valid = validateSubtitleLines(complete);
	if (valid.ok) {
		return { ok: true, lines: valid.value };
	}
	for (const error of valid.error.errors) {
		const index = error.lineIndex - 1;
		const message = reasonMessage[error.reason];
		errors[index] =
			errors[index] === undefined ? message : `${errors[index]} ${message}`;
	}
	return { ok: false, errors };
};
