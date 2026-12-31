import { describe, expect, it } from "vitest";
import { type SubtitleLineInput, validateSubtitleLines } from "./clipSubtitle";

const line = (
	startMs: number,
	endMs: number,
	text = "text",
): SubtitleLineInput => ({ startMs, endMs, text });

const cases: readonly {
	name: string;
	lines: readonly SubtitleLineInput[];
	expected: readonly string[];
}[] = [
	{ name: "no lines", lines: [], expected: [] },
	{
		name: "ordered and not overlapping",
		lines: [line(0, 1000), line(1000, 2000)],
		expected: [],
	},
	{
		name: "negative start",
		lines: [line(-1, 1000)],
		expected: ["1:start_negative"],
	},
	{
		name: "end equal to start",
		lines: [line(1000, 1000)],
		expected: ["1:end_not_after_start"],
	},
	{
		name: "start is NaN",
		lines: [line(Number.NaN, 1000)],
		expected: ["1:not_finite"],
	},
	{
		name: "end is Infinity",
		lines: [line(0, Number.POSITIVE_INFINITY)],
		expected: ["1:not_finite"],
	},
	{
		name: "blank text",
		lines: [line(0, 1000, "  ")],
		expected: ["1:text_empty"],
	},
	{
		name: "overlap with the previous line",
		lines: [line(0, 1000), line(900, 2000)],
		expected: ["2:overlap"],
	},
	{
		name: "start before the previous start",
		lines: [line(1000, 2000), line(500, 900)],
		expected: ["2:out_of_order"],
	},
	{
		name: "several errors keep their line index",
		lines: [line(0, 1000), line(500, 400, ""), line(400, 600)],
		expected: [
			"2:end_not_after_start",
			"2:text_empty",
			"2:overlap",
			"3:out_of_order",
		],
	},
];

describe("validateSubtitleLines", () => {
	it("reports each time order, overlap and text error with its line index", () => {
		const results = cases.map((c) => {
			const result = validateSubtitleLines(c.lines);
			return {
				name: c.name,
				errors: result.ok
					? []
					: result.error.errors.map(
							(error) => `${error.lineIndex}:${error.reason}`,
						),
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, errors: [...c.expected] })),
		);
	});
});
