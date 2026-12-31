import { describe, expect, it } from "vitest";
import { type ClipObservation, judgeCheckVerdict } from "./clipCandidateCheck";
import type { StyleGuideRule, StyleRuleValue } from "./styleGuideRule";

const observation: ClipObservation = { durationSeconds: 60, subtitlePosition: "bottom", maxSubtitleCharsPerLine: 20 };

const ruleWith = (value: StyleRuleValue, status: StyleGuideRule["status"] = "confirmed"): StyleGuideRule => ({
	id: "rule-1",
	styleGuideId: "style-guide-1",
	status,
	value,
});

const cases: readonly { name: string; rule: StyleGuideRule; observation: ClipObservation; expected: string }[] = [
	{ name: "duration equal to target", rule: ruleWith({ itemCode: "duration", targetSeconds: 60 }), observation, expected: "match" },
	{ name: "duration differs from target", rule: ruleWith({ itemCode: "duration", targetSeconds: 45 }), observation, expected: "fix" },
	{ name: "position equal", rule: ruleWith({ itemCode: "subtitle_position", position: "bottom" }), observation, expected: "match" },
	{ name: "position differs", rule: ruleWith({ itemCode: "subtitle_position", position: "top" }), observation, expected: "fix" },
	{
		name: "position not observed",
		rule: ruleWith({ itemCode: "subtitle_position", position: "top" }),
		observation: { ...observation, subtitlePosition: null },
		expected: "undecided",
	},
	{ name: "characters within the limit", rule: ruleWith({ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 20 }), observation, expected: "match" },
	{ name: "characters over the limit", rule: ruleWith({ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 10 }), observation, expected: "fix" },
	{
		name: "characters not observed",
		rule: ruleWith({ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 10 }),
		observation: { ...observation, maxSubtitleCharsPerLine: null },
		expected: "undecided",
	},
	{
		name: "draft rule is always undecided",
		rule: ruleWith({ itemCode: "duration", targetSeconds: 60 }, "draft"),
		observation,
		expected: "undecided",
	},
];

describe("judgeCheckVerdict", () => {
	it("returns match, fix or undecided for each style item", () => {
		expect(cases.map((c) => ({ name: c.name, verdict: judgeCheckVerdict(c.rule, c.observation) }))).toEqual(
			cases.map((c) => ({ name: c.name, verdict: c.expected })),
		);
	});
});
