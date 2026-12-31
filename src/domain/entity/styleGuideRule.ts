import { type DomainResult, fail, succeed } from "../result";

export type SubtitlePosition = "top" | "middle" | "bottom";

export type StyleRuleValue =
	| { itemCode: "duration"; targetSeconds: number }
	| { itemCode: "subtitle_position"; position: SubtitlePosition }
	| { itemCode: "subtitle_chars_per_line"; maxCharsPerLine: number };

export type StyleRuleStatus = "draft" | "confirmed";

export type StyleGuideRule = {
	id: string;
	styleGuideId: string;
	status: StyleRuleStatus;
	value: StyleRuleValue;
};

export type StyleRuleValueError =
	| { reason: "target_seconds_not_positive_integer" }
	| { reason: "max_chars_not_positive_integer" }
	| { reason: "position_invalid" };

const subtitlePositions: readonly SubtitlePosition[] = [
	"top",
	"middle",
	"bottom",
];

export const validateStyleRuleValue = (
	value: StyleRuleValue,
): DomainResult<StyleRuleValue, StyleRuleValueError> => {
	switch (value.itemCode) {
		case "duration":
			return Number.isInteger(value.targetSeconds) && value.targetSeconds > 0
				? succeed(value)
				: fail({ reason: "target_seconds_not_positive_integer" });
		case "subtitle_chars_per_line":
			return Number.isInteger(value.maxCharsPerLine) &&
				value.maxCharsPerLine > 0
				? succeed(value)
				: fail({ reason: "max_chars_not_positive_integer" });
		case "subtitle_position":
			return subtitlePositions.includes(value.position)
				? succeed(value)
				: fail({ reason: "position_invalid" });
	}
};

export const confirmStyleGuideRule = (
	rule: StyleGuideRule,
): StyleGuideRule => ({ ...rule, status: "confirmed" });
