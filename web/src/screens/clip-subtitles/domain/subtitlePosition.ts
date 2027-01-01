import type {
	StyleRuleValue,
	SubtitlePosition,
} from "../../../../../src/domain/entity/styleGuideRule";

/** The overlay position when no criterion of the style guide sets one. */
export const DEFAULT_SUBTITLE_POSITION: SubtitlePosition = "bottom";

/** The subtitle position the style guide sets, read from the criteria of the check. */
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
