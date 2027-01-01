import { describe, expect, it } from "vitest";
import { orderCheckItems } from "./clipChecks";

const item = (
	itemCode: "duration" | "subtitle_position" | "subtitle_chars_per_line",
) => ({
	check: { itemCode },
});

describe("orderCheckItems", () => {
	it.each([
		{
			name: "keeps the duration, position, characters order whatever the stored order",
			input: [
				"subtitle_chars_per_line",
				"subtitle_position",
				"duration",
			] as const,
			expected: ["duration", "subtitle_position", "subtitle_chars_per_line"],
		},
		{
			name: "returns the same order for any permutation of the three items",
			input: [
				"subtitle_position",
				"duration",
				"subtitle_chars_per_line",
			] as const,
			expected: ["duration", "subtitle_position", "subtitle_chars_per_line"],
		},
	])("$name", ({ input, expected }) => {
		const ordered = orderCheckItems(input.map(item));
		expect(ordered.map((row) => row.check.itemCode)).toEqual(expected);
	});
});
