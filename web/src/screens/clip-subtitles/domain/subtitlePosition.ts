import type {
	StyleRuleValue,
	SubtitlePosition,
} from "../../../../../src/domain/entity/styleGuideRule";

export const DEFAULT_SUBTITLE_POSITION: SubtitlePosition = "bottom";

export const subtitlePositionOf = (
	rules: ReadonlyArray<StyleRuleValue | null>,
): SubtitlePosition => {
	for (const rule of rules) {
		if (rule?.itemCode === "subtitle_position") {
			return rule.position;
		}
	}
	return DEFAULT_SUBTITLE_POSITION;
};
