import { describe, expect, it } from "vitest";
import {
	planUploadParts,
	uploadProgressPercent,
	type UploadPartRange,
} from "./uploadParts";

describe("planUploadParts", () => {
	it.each<{
		name: string;
		sizeBytes: number;
		partBytes: number;
		expected: UploadPartRange[];
	}>([
		{
			name: "an empty file has no parts",
			sizeBytes: 0,
			partBytes: 10,
			expected: [],
		},
		{
			name: "a file smaller than one part is a single part",
			sizeBytes: 4,
			partBytes: 10,
			expected: [{ partNumber: 1, start: 0, end: 4 }],
		},
		{
			name: "a file of exactly two parts has no short third part",
			sizeBytes: 20,
			partBytes: 10,
			expected: [
				{ partNumber: 1, start: 0, end: 10 },
				{ partNumber: 2, start: 10, end: 20 },
			],
		},
		{
			name: "the last part carries the remainder",
			sizeBytes: 25,
			partBytes: 10,
			expected: [
				{ partNumber: 1, start: 0, end: 10 },
				{ partNumber: 2, start: 10, end: 20 },
				{ partNumber: 3, start: 20, end: 25 },
			],
		},
	])("$name", ({ sizeBytes, partBytes, expected }) => {
		expect(planUploadParts(sizeBytes, partBytes)).toEqual(expected);
	});

	it("covers every byte exactly once", () => {
		const ranges = planUploadParts(123_456_789);
		expect(ranges[0]?.start).toBe(0);
		expect(ranges.at(-1)?.end).toBe(123_456_789);
		for (let index = 1; index < ranges.length; index += 1) {
			expect(ranges[index]?.start).toBe(ranges[index - 1]?.end);
		}
	});

	it.each([0, -1, 1.5])("refuses a part size of %s", (partBytes) => {
		expect(() => planUploadParts(10, partBytes)).toThrow(RangeError);
	});
});

describe("uploadProgressPercent", () => {
	it.each([
		{ completed: 0, total: 0, expected: 0 },
		{ completed: 1, total: 4, expected: 25 },
		{ completed: 2, total: 3, expected: 66 },
		{ completed: 3, total: 3, expected: 100 },
	])(
		"$completed of $total is $expected percent",
		({ completed, total, expected }) => {
			expect(uploadProgressPercent(completed, total)).toBe(expected);
		},
	);
});
