import { describe, expect, it } from "vitest";
import type { StyleGuideRule, StyleRuleValue } from "./styleGuideRule";
import { type ClipObservation, judgeCheckVerdict } from "./clipCandidateCheck";

const ruleOf = (
	value: StyleRuleValue,
	status: StyleGuideRule["status"] = "confirmed",
): StyleGuideRule => ({
	id: "rule-1",
	styleGuideId: "style-guide-1",
	status,
	value,
});

const observation = (
	overrides: Partial<ClipObservation> = {},
): ClipObservation => ({
	durationSeconds: 30,
	subtitlePosition: "bottom",
	maxSubtitleCharsPerLine: 12,
	...overrides,
});

describe("judgeCheckVerdict", () => {
	it.each([
		{
			name: "duration at the upper limit is a match",
			rule: ruleOf({ itemCode: "duration", targetSeconds: 60 }),
			observed: observation({ durationSeconds: 60 }),
			expected: "match",
		},
		{
			name: "duration below the upper limit is a match",
			rule: ruleOf({ itemCode: "duration", targetSeconds: 60 }),
			observed: observation({ durationSeconds: 12.5 }),
			expected: "match",
		},
		{
			name: "duration one second over the upper limit is a fix",
			rule: ruleOf({ itemCode: "duration", targetSeconds: 60 }),
			observed: observation({ durationSeconds: 61 }),
			expected: "fix",
		},
		{
			name: "duration check on a draft rule is undecided",
			rule: ruleOf({ itemCode: "duration", targetSeconds: 60 }, "draft"),
			observed: observation({ durationSeconds: 30 }),
			expected: "undecided",
		},
		{
			name: "subtitle position equal to the rule is a match",
			rule: ruleOf({ itemCode: "subtitle_position", position: "bottom" }),
			observed: observation({ subtitlePosition: "bottom" }),
			expected: "match",
		},
		{
			name: "subtitle position different from the rule is a fix",
			rule: ruleOf({ itemCode: "subtitle_position", position: "top" }),
			observed: observation({ subtitlePosition: "bottom" }),
			expected: "fix",
		},
		{
			name: "subtitle position check on a draft rule is undecided",
			rule: ruleOf({ itemCode: "subtitle_position", position: "top" }, "draft"),
			observed: observation({ subtitlePosition: "bottom" }),
			expected: "undecided",
		},
		{
			name: "characters per line at the limit is a match",
			rule: ruleOf({
				itemCode: "subtitle_chars_per_line",
				maxCharsPerLine: 16,
			}),
			observed: observation({ maxSubtitleCharsPerLine: 16 }),
			expected: "match",
		},
		{
			name: "characters per line over the limit is a fix",
			rule: ruleOf({
				itemCode: "subtitle_chars_per_line",
				maxCharsPerLine: 16,
			}),
			observed: observation({ maxSubtitleCharsPerLine: 17 }),
			expected: "fix",
		},
	])("$name", ({ rule, observed, expected }) => {
		expect(judgeCheckVerdict(rule, observed)).toBe(expected);
	});
});
