import { describe, expect, it } from "vitest";
import {
	buildClipTableCsv,
	buildExportFileName,
	buildSubtitleSrt,
	formatClockTimestamp,
	formatSrtTimestamp,
	neutralizeSpreadsheetFormula,
} from "./clipExportJob";

describe("buildExportFileName", () => {
	it("keeps the first title verbatim and adds the candidate count suffix before the extension", () => {
		const cases = [
			{
				input: {
					firstTitle: "字幕A",
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: "字幕A.srt",
			},
			{
				input: {
					firstTitle: "字幕A",
					additionalCount: 2,
					format: "srt" as const,
				},
				expected: "字幕A ほか 2 件.srt",
			},
			{
				input: {
					firstTitle: "字幕A",
					additionalCount: 0,
					format: "csv" as const,
				},
				expected: "字幕A.csv",
			},
			...Array.from('/\\:*?"<>|', (character) => ({
				input: {
					firstTitle: `A${character}B`,
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: `A${character}B.srt`,
			})),
			...Array.from(
				["\u0000", "\u0001", "\u001f", "\u007f", "\n", "\r"],
				(character) => ({
					input: {
						firstTitle: `A${character}B`,
						additionalCount: 0,
						format: "srt" as const,
					},
					expected: `A${character}B.srt`,
				}),
			),
			{
				input: {
					firstTitle: "  title  ",
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: "  title  .srt",
			},
			{
				input: {
					firstTitle: `Part 1/2: ${"x".repeat(70)}`,
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: `Part 1/2: ${"x".repeat(70)}.srt`,
			},
			{
				input: {
					firstTitle: "😀".repeat(61),
					additionalCount: 1,
					format: "srt" as const,
				},
				expected: `${"😀".repeat(61)} ほか 1 件.srt`,
			},
			{
				input: {
					firstTitle: "con",
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: "con.srt",
			},
			{
				input: {
					firstTitle: "CON",
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: "CON.srt",
			},
			{
				input: {
					firstTitle: "LPT9",
					additionalCount: 0,
					format: "csv" as const,
				},
				expected: "LPT9.csv",
			},
			{
				input: {
					firstTitle: " \t\r\n ",
					additionalCount: 0,
					format: "srt" as const,
				},
				expected: " \t\r\n .srt",
			},
		];
		expect(cases.map(({ input }) => buildExportFileName(input))).toEqual(
			cases.map(({ expected }) => expected),
		);
	});
});

describe("timestamp formatting", () => {
	it("formats clock and SRT timestamps with hours, minutes, seconds and milliseconds", () => {
		const cases = [
			{ seconds: 0, clock: "00:00:00", ms: 0, srt: "00:00:00,000" },
			{ seconds: 61.9, clock: "00:01:01", ms: 61_009, srt: "00:01:01,009" },
			{ seconds: 3723, clock: "01:02:03", ms: 3_723_500, srt: "01:02:03,500" },
		];
		expect(
			cases.map((c) => ({
				clock: formatClockTimestamp(c.seconds),
				srt: formatSrtTimestamp(c.ms),
			})),
		).toEqual(cases.map((c) => ({ clock: c.clock, srt: c.srt })));
	});
});

describe("buildSubtitleSrt", () => {
	it("writes numbered blocks with UTC-independent timestamps", () => {
		const result = buildSubtitleSrt([
			{ startMs: 0, endMs: 1500, text: "first" },
			{ startMs: 2000, endMs: 3000, text: "second" },
		]);
		expect(result).toEqual({
			ok: true,
			value:
				"1\n00:00:00,000 --> 00:00:01,500\nfirst\n\n2\n00:00:02,000 --> 00:00:03,000\nsecond\n",
		});
	});

	it.each([
		{
			name: "a single line break",
			text: "second\nline two",
			expected: "second line two",
		},
		{
			name: "a blank line",
			text: "second\n\nline two",
			expected: "second line two",
		},
		{ name: "CRLF blank lines", text: "a\r\n\r\nb", expected: "a b" },
		{ name: "spaces around breaks", text: "a \n  b", expected: "a b" },
	])(
		"collapses $name inside one cue into a single space",
		({ text, expected }) => {
			expect(buildSubtitleSrt([{ startMs: 0, endMs: 1000, text }])).toEqual({
				ok: true,
				value: `1\n00:00:00,000 --> 00:00:01,000\n${expected}\n`,
			});
		},
	);

	it("does not let a subtitle text add another cue", () => {
		const result = buildSubtitleSrt([
			{
				startMs: 0,
				endMs: 1000,
				text: "hello\n\n2\n00:00:05,000 --> 00:00:06,000\ninjected",
			},
		]);
		expect(result).toEqual({
			ok: true,
			value:
				"1\n00:00:00,000 --> 00:00:01,000\nhello 2 00:00:05,000 --> 00:00:06,000 injected\n",
		});
	});

	it("returns the validation errors and writes nothing when the lines are invalid", () => {
		const result = buildSubtitleSrt([
			{ startMs: 0, endMs: 2000, text: "first" },
			{ startMs: 1000, endMs: 3000, text: "overlap" },
		]);
		expect(result.ok ? "written" : result.error.errors).toEqual([
			{ lineIndex: 2, reason: "overlap" },
		]);
	});

	it("writes an empty file for no lines", () => {
		expect(buildSubtitleSrt([])).toEqual({ ok: true, value: "" });
	});
});

describe("neutralizeSpreadsheetFormula", () => {
	it("prefixes a value that starts with one of the six formula characters and leaves the others", () => {
		const cases = [
			{ value: '=HYPERLINK("x")', expected: '\'=HYPERLINK("x")' },
			{ value: "+1", expected: "'+1" },
			{ value: "-Intro", expected: "'-Intro" },
			{ value: "@SUM(A1)", expected: "'@SUM(A1)" },
			{ value: "\t=1", expected: "'\t=1" },
			{ value: "\rabc", expected: "'\rabc" },
			{ value: " =1+1", expected: " =1+1" },
			{ value: "\nabc", expected: "\nabc" },
			{ value: "plain text", expected: "plain text" },
			{ value: "a=b", expected: "a=b" },
			{ value: "", expected: "" },
		];
		expect(cases.map((c) => neutralizeSpreadsheetFormula(c.value))).toEqual(
			cases.map((c) => c.expected),
		);
	});
});

describe("buildClipTableCsv", () => {
	it("writes a header and one row per clip with formula-safe text cells", () => {
		const csv = buildClipTableCsv([
			{
				number: 1,
				title: "=cmd",
				startSeconds: 0,
				endSeconds: 60,
				reason: "a,b",
			},
		]);
		expect(csv).toBe(
			'No,Title,Start,End,Reason\r\n1,\'=cmd,00:00:00,00:01:00,"a,b"',
		);
	});
});
