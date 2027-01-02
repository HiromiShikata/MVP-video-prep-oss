import { describe, expect, it } from "vitest";
import type { StyleRuleValue } from "../../../../../src/domain/entity/styleGuideRule";
import {
	DEFAULT_SUBTITLE_POSITION,
	subtitlePositionOf,
} from "./subtitlePosition";

describe("subtitlePositionOf", () => {
	it.each<{
		name: string;
		rules: ReadonlyArray<StyleRuleValue>;
		expected: string;
	}>([
		{
			name: "no criteria falls back to the default",
			rules: [],
			expected: DEFAULT_SUBTITLE_POSITION,
		},
		{
			name: "a criterion without a position falls back to the default",
			rules: [{ itemCode: "duration", targetSeconds: 60 }],
			expected: DEFAULT_SUBTITLE_POSITION,
		},
		{
			name: "the position of the subtitle criterion",
			rules: [
				{ itemCode: "duration", targetSeconds: 60 },
				{ itemCode: "subtitle_position", position: "top" },
			],
			expected: "top",
		},
	])("$name", ({ rules, expected }) => {
		expect(subtitlePositionOf(rules)).toBe(expected);
	});
});
