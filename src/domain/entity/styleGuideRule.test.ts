import { describe, expect, it } from "vitest";
import {
	confirmStyleGuideRule,
	type StyleGuideRule,
	type StyleRuleValue,
	validateStyleRuleValue,
} from "./styleGuideRule";

describe("validateStyleRuleValue", () => {
	it("accepts well-formed values of the three style items and rejects the others", () => {
		const cases: readonly {
			name: string;
			value: StyleRuleValue;
			expected: string | null;
		}[] = [
			{
				name: "duration of 60 seconds",
				value: { itemCode: "duration", targetSeconds: 60 },
				expected: null,
			},
			{
				name: "zero duration",
				value: { itemCode: "duration", targetSeconds: 0 },
				expected: "target_seconds_not_positive_integer",
			},
			{
				name: "fractional duration",
				value: { itemCode: "duration", targetSeconds: 1.5 },
				expected: "target_seconds_not_positive_integer",
			},
			{
				name: "subtitle position bottom",
				value: { itemCode: "subtitle_position", position: "bottom" },
				expected: null,
			},
			{
				name: "unknown subtitle position",
				value: {
					itemCode: "subtitle_position",
					position: "left" as unknown as "top",
				},
				expected: "position_invalid",
			},
			{
				name: "20 characters per line",
				value: { itemCode: "subtitle_chars_per_line", maxCharsPerLine: 20 },
				expected: null,
			},
			{
				name: "negative characters per line",
				value: { itemCode: "subtitle_chars_per_line", maxCharsPerLine: -1 },
				expected: "max_chars_not_positive_integer",
			},
		];
		const results = cases.map((c) => {
			const result = validateStyleRuleValue(c.value);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.expected })),
		);
	});

	it("confirms a draft rule", () => {
		const draft: StyleGuideRule = {
			id: "rule-1",
			styleGuideId: "style-guide-1",
			status: "draft",
			value: { itemCode: "duration", targetSeconds: 60 },
		};
		expect(confirmStyleGuideRule(draft).status).toBe("confirmed");
	});
});
