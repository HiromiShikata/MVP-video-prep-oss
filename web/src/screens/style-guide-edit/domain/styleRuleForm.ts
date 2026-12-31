import type {
	StyleGuideRule,
	StyleRuleStatus,
	StyleRuleValue,
	SubtitlePosition,
} from "../../../../../src/domain/entity/styleGuideRule";
import { formatTimecode, parseTimecode } from "../../../format/timecode";

/** The text the user types for the three items. Every item is required to save. */
export type StyleRuleForm = {
	duration: string;
	subtitlePosition: SubtitlePosition | "";
	charsPerLine: string;
	status: StyleRuleStatus;
};

export type StyleRuleFormErrors = {
	duration: string | null;
	subtitlePosition: string | null;
	charsPerLine: string | null;
};

export const NO_STYLE_RULE_FORM_ERRORS: StyleRuleFormErrors = {
	duration: null,
	subtitlePosition: null,
	charsPerLine: null,
};

const subtitlePositionOf = (
	rules: ReadonlyArray<StyleGuideRule>,
): SubtitlePosition | "" => {
	const rule = rules.find(
		(item) => item.value.itemCode === "subtitle_position",
	);
	return rule?.value.itemCode === "subtitle_position"
		? rule.value.position
		: "";
};

/** Fills the form from the saved rules; an item with no rule starts blank. */
export const formFromRules = (
	rules: ReadonlyArray<StyleGuideRule>,
): StyleRuleForm => {
	const duration = rules.find((item) => item.value.itemCode === "duration");
	const chars = rules.find(
		(item) => item.value.itemCode === "subtitle_chars_per_line",
	);
	const status: StyleRuleStatus =
		rules.length > 0 && rules.every((item) => item.status === "confirmed")
			? "confirmed"
			: "draft";
	return {
		duration:
			duration?.value.itemCode === "duration"
				? formatTimecode(duration.value.targetSeconds)
				: "",
		subtitlePosition: subtitlePositionOf(rules),
		charsPerLine:
			chars?.value.itemCode === "subtitle_chars_per_line"
				? String(chars.value.maxCharsPerLine)
				: "",
		status,
	};
};

const positiveIntegerText = (text: string): number | null => {
	const trimmed = text.trim();
	if (!/^\d+$/.test(trimmed)) {
		return null;
	}
	const value = Number(trimmed);
	return value > 0 ? value : null;
};

export const validateStyleRuleForm = (
	form: StyleRuleForm,
): StyleRuleFormErrors => ({
	duration:
		form.duration.trim() === ""
			? "尺を入力してください。"
			: parseTimecode(form.duration) === null ||
					parseTimecode(form.duration) === 0
				? "00:00:00 の形で、1 秒以上を入力してください。"
				: null,
	subtitlePosition:
		form.subtitlePosition === "" ? "テロップの位置を選んでください。" : null,
	charsPerLine:
		form.charsPerLine.trim() === ""
			? "字幕の文字数を入力してください。"
			: positiveIntegerText(form.charsPerLine) === null
				? "1 以上の整数を入力してください。"
				: null,
});

export const hasStyleRuleFormErrors = (errors: StyleRuleFormErrors): boolean =>
	errors.duration !== null ||
	errors.subtitlePosition !== null ||
	errors.charsPerLine !== null;

/**
 * Turns a valid form into the three rule values the API stores. The caller
 * must check the errors first; an invalid form yields no values.
 */
export const toStyleRuleValues = (
	form: StyleRuleForm,
): ReadonlyArray<StyleRuleValue> => {
	const targetSeconds = parseTimecode(form.duration);
	const maxCharsPerLine = positiveIntegerText(form.charsPerLine);
	if (
		targetSeconds === null ||
		targetSeconds === 0 ||
		maxCharsPerLine === null ||
		form.subtitlePosition === ""
	) {
		return [];
	}
	return [
		{ itemCode: "duration", targetSeconds },
		{ itemCode: "subtitle_position", position: form.subtitlePosition },
		{ itemCode: "subtitle_chars_per_line", maxCharsPerLine },
	];
};
