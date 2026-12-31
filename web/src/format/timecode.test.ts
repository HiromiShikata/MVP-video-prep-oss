import { describe, expect, it } from "vitest";
import { formatTimecode, parseTimecode } from "./timecode";

describe("formatTimecode", () => {
	it.each([
		{ seconds: 0, expected: "00:00:00" },
		{ seconds: 59, expected: "00:00:59" },
		{ seconds: 61.9, expected: "00:01:01" },
		{ seconds: 3725, expected: "01:02:05" },
		{ seconds: -4, expected: "00:00:00" },
	])("formats $seconds seconds as $expected", ({ seconds, expected }) => {
		expect(formatTimecode(seconds)).toBe(expected);
	});
});

describe("parseTimecode", () => {
	it.each([
		{ text: "00:00:00", expected: 0 },
		{ text: "00:00:45", expected: 45 },
		{ text: "01:02:05", expected: 3725 },
		{ text: " 00:01:30 ", expected: 90 },
		{ text: "1:2:5", expected: null },
		{ text: "00:60:00", expected: null },
		{ text: "45", expected: null },
		{ text: "", expected: null },
	])("reads $text as $expected", ({ text, expected }) => {
		expect(parseTimecode(text)).toBe(expected);
	});

	it("round-trips every formatted value", () => {
		for (const seconds of [1, 59, 60, 3599, 3600, 86399]) {
			expect(parseTimecode(formatTimecode(seconds))).toBe(seconds);
		}
	});
});
