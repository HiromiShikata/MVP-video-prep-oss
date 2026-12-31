import type {
	StyleGuideRule,
	StyleRuleValue,
	SubtitlePosition,
} from "../../../../../src/domain/entity/styleGuideRule";
import { formatTimecode } from "../../../format/timecode";

export type StyleRuleItemCode = StyleRuleValue["itemCode"];

/** The three items every style guide carries, in the order the screen lists them. */
export const styleRuleItemCodes: ReadonlyArray<StyleRuleItemCode> = [
	"duration",
	"subtitle_position",
	"subtitle_chars_per_line",
];

export const styleRuleItemLabels: Record<StyleRuleItemCode, string> = {
	duration: "尺",
	subtitle_position: "テロップの位置",
	subtitle_chars_per_line: "字幕の文字数",
};

export const subtitlePositionLabels: Record<SubtitlePosition, string> = {
	top: "上",
	middle: "中",
	bottom: "下",
};

export type StyleRuleRow = {
	itemCode: StyleRuleItemCode;
	label: string;
	rule: StyleGuideRule | null;
};

/** One row per item; an item with no saved rule keeps a null rule. */
export const buildStyleRuleRows = (
	rules: ReadonlyArray<StyleGuideRule>,
): ReadonlyArray<StyleRuleRow> =>
	styleRuleItemCodes.map((itemCode) => ({
		itemCode,
		label: styleRuleItemLabels[itemCode],
		rule: rules.find((rule) => rule.value.itemCode === itemCode) ?? null,
	}));

/**
 * The duration is an upper limit: a cut at or under it fits, and a longer cut
 * needs fixing. The label says so.
 */
export const describeStyleRuleValue = (value: StyleRuleValue): string => {
	switch (value.itemCode) {
		case "duration":
			return `上限 ${formatTimecode(value.targetSeconds)}`;
		case "subtitle_position":
			return subtitlePositionLabels[value.position];
		case "subtitle_chars_per_line":
			return `${value.maxCharsPerLine} 文字 / 行`;
	}
};
