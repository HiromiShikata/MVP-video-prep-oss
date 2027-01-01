import { describe, expect, it } from "vitest";
import { checkRowsOf, orderCheckItems } from "./clipChecks";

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

describe("checkRowsOf", () => {
	const observation = {
		durationSeconds: 30,
		subtitlePosition: null,
		maxSubtitleCharsPerLine: null,
	};

	it("lists all three items in order when the guide has no rules, each undecided with an empty rule", () => {
		const rows = checkRowsOf({
			candidateId: "candidate-1",
			guideId: "guide-1",
			rules: [],
			observation,
		});
		expect(rows.map((row) => row.check.itemCode)).toEqual([
			"duration",
			"subtitle_position",
			"subtitle_chars_per_line",
		]);
		expect(rows.map((row) => row.check.verdict)).toEqual([
			"undecided",
			"undecided",
			"undecided",
		]);
		expect(rows.map((row) => row.rule)).toEqual([null, null, null]);
	});

	it("judges a registered item and lists the unregistered ones undecided", () => {
		const rows = checkRowsOf({
			candidateId: "candidate-1",
			guideId: "guide-1",
			rules: [
				{
					id: "rule-1",
					styleGuideId: "guide-1",
					status: "confirmed",
					value: { itemCode: "duration", targetSeconds: 60 },
				},
			],
			observation,
		});
		expect(rows.map((row) => row.check.verdict)).toEqual([
			"match",
			"undecided",
			"undecided",
		]);
		expect(rows[0]?.rule).toEqual({ itemCode: "duration", targetSeconds: 60 });
		expect(rows[1]?.rule).toBeNull();
	});
});
