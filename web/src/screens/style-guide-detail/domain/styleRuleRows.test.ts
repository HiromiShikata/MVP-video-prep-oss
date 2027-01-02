import { describe, expect, it } from "vitest";
import type { StyleGuideRule } from "../../../../../src/domain/entity/styleGuideRule";
import { buildStyleRuleRows, describeStyleRuleValue } from "./styleRuleRows";

const durationRule: StyleGuideRule = {
	id: "r1",
	styleGuideId: "g1",
	status: "confirmed",
	value: { itemCode: "duration", targetSeconds: 75 },
};

describe("buildStyleRuleRows", () => {
	it("returns the three items in order, with null where no rule is saved", () => {
		const rows = buildStyleRuleRows([durationRule]);
		expect(rows.map((row) => row.label)).toEqual([
			"尺",
			"テロップの位置",
			"字幕の文字数",
		]);
		expect(rows[0]?.rule).toEqual(durationRule);
		expect(rows[1]?.rule).toBeNull();
		expect(rows[2]?.rule).toBeNull();
	});

	it("returns three empty rows when the guide has no rules", () => {
		expect(buildStyleRuleRows([]).every((row) => row.rule === null)).toBe(true);
	});
});

describe("describeStyleRuleValue", () => {
	it.each([
		{
			value: { itemCode: "duration" as const, targetSeconds: 75 },
			expected: "上限 00:01:15",
		},
		{
			value: {
				itemCode: "subtitle_position" as const,
				position: "bottom" as const,
			},
			expected: "下",
		},
		{
			value: {
				itemCode: "subtitle_chars_per_line" as const,
				maxCharsPerLine: 16,
			},
			expected: "16 文字 / 行",
		},
	])("describes $value.itemCode", ({ value, expected }) => {
		expect(describeStyleRuleValue(value)).toBe(expected);
	});
});
