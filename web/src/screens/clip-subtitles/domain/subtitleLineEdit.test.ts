import { describe, expect, it } from "vitest";
import { toSingleLineText } from "./subtitleLineEdit";
import {
	type EditableSubtitleLine,
	parseEditableSubtitleLines,
	removeSubtitleLine,
	toEditableSubtitleLines,
	updateSubtitleLine,
} from "./subtitleLineEdit";

const line = (
	key: string,
	startText: string,
	endText: string,
	text: string,
): EditableSubtitleLine => ({ key, startText, endText, text });

describe("parseEditableSubtitleLines", () => {
	it.each<{
		name: string;
		lines: ReadonlyArray<EditableSubtitleLine>;
		expected:
			| { ok: true; startMs: number[] }
			| { ok: false; errors: Record<number, string> };
	}>([
		{
			name: "ordered, non-overlapping lines are accepted in milliseconds",
			lines: [
				line("a", "00:00:00,000", "00:00:01,500", "one"),
				line("b", "00:00:02,000", "00:00:03,000", "two"),
			],
			expected: { ok: true, startMs: [0, 2000] },
		},
		{
			name: "a time that is not HH:MM:SS,mmm is reported on its line",
			lines: [
				line("a", "00:00:00,000", "00:00:01,500", "one"),
				line("b", "00:00:02.000", "00:00:03,000", "two"),
			],
			expected: {
				ok: false,
				errors: { 1: "時刻は 00:00:00,000 の形で入力します。" },
			},
		},
		{
			name: "an end not after its start is reported on that line",
			lines: [line("a", "00:00:02,000", "00:00:02,000", "one")],
			expected: { ok: false, errors: { 0: "終了は開始より後にします。" } },
		},
		{
			name: "an empty text is reported on its line",
			lines: [line("a", "00:00:00,000", "00:00:01,000", "  ")],
			expected: { ok: false, errors: { 0: "文字を入力します。" } },
		},
		{
			name: "overlapping lines are reported on the later line",
			lines: [
				line("a", "00:00:00,000", "00:00:02,000", "one"),
				line("b", "00:00:01,000", "00:00:03,000", "two"),
			],
			expected: { ok: false, errors: { 1: "前の行と時間が重なっています。" } },
		},
	])("$name", ({ lines, expected }) => {
		const result = parseEditableSubtitleLines(lines);
		if (expected.ok) {
			expect(result.ok).toBe(true);
			if (result.ok) {
				expect(result.lines.map((item) => item.startMs)).toEqual(
					expected.startMs,
				);
			}
		} else {
			expect(result).toEqual({ ok: false, errors: expected.errors });
		}
	});
});

describe("line editing", () => {
	const lines = [
		line("a", "00:00:00,000", "00:00:01,000", "one"),
		line("b", "00:00:01,000", "00:00:02,000", "two"),
	];

	it("updating one field changes only that line", () => {
		expect(updateSubtitleLine(lines, 1, "text", "changed")).toEqual([
			lines[0],
			{ ...lines[1], text: "changed" },
		]);
	});

	it("removing a line keeps the order of the others", () => {
		expect(removeSubtitleLine(lines, 0)).toEqual([lines[1]]);
	});

	it("saved lines show their times in the subtitle format", () => {
		expect(
			toEditableSubtitleLines([
				{
					id: "a",
					subtitleDraftId: "d",
					startMs: 1500,
					endMs: 3661001,
					text: "x",
				},
			]),
		).toEqual([
			{
				key: "a",
				startText: "00:00:01,500",
				endText: "01:01:01,001",
				text: "x",
			},
		]);
	});
});

describe("toSingleLineText", () => {
	it.each<{ name: string; typed: string; expected: string }>([
		{
			name: "keeps text as typed",
			typed: "Example line",
			expected: "Example line",
		},
		{
			name: "drops a line feed from a paste",
			typed: "one\ntwo",
			expected: "onetwo",
		},
		{
			name: "drops a CRLF from a paste",
			typed: "one\r\ntwo",
			expected: "onetwo",
		},
	])("$name", ({ typed, expected }) => {
		expect(toSingleLineText(typed)).toBe(expected);
	});
});
