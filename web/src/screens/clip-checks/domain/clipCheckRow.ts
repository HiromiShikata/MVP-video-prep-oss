import type {
	CheckVerdict,
	ClipObservation,
} from "../../../../../src/domain/entity/clipCandidateCheck";
import type {
	StyleRuleValue,
	SubtitlePosition,
} from "../../../../../src/domain/entity/styleGuideRule";
import type { ClipCheckRow } from "./api";

export type CheckFilter = "all" | CheckVerdict;

export type CheckFilterItem = {
	key: CheckFilter;
	label: string;
};

export const checkFilterItems: ReadonlyArray<CheckFilterItem> = [
	{ key: "all", label: "すべて" },
	{ key: "match", label: "合う" },
	{ key: "fix", label: "直す" },
	{ key: "undecided", label: "未確定" },
];

export type CheckVerdictBadge = {
	tone: "success" | "fix" | "pending";
	label: string;
};

export const checkVerdictBadge = (verdict: CheckVerdict): CheckVerdictBadge => {
	switch (verdict) {
		case "match":
			return { tone: "success", label: "合う" };
		case "fix":
			return { tone: "fix", label: "直す" };
		case "undecided":
			return { tone: "pending", label: "未確定" };
	}
};

export const checkItemLabel = (
	itemCode: StyleRuleValue["itemCode"],
): string => {
	switch (itemCode) {
		case "duration":
			return "尺";
		case "subtitle_position":
			return "テロップの位置";
		case "subtitle_chars_per_line":
			return "字幕の文字数";
	}
};

const positionLabel: Record<SubtitlePosition, string> = {
	top: "上",
	middle: "中",
	bottom: "下",
};

/** The criterion as the user reads it, such as `60 秒以下`. */
export const describeRule = (rule: StyleRuleValue | null): string => {
	if (rule === null) return "";
	switch (rule.itemCode) {
		case "duration":
			return `${rule.targetSeconds} 秒以下`;
		case "subtitle_position":
			return `${positionLabel[rule.position]}`;
		case "subtitle_chars_per_line":
			return `${rule.maxCharsPerLine} 文字以内`;
	}
};

/** What the candidate shows for the same item; `—` when it is not known yet. */
export const describeObservation = (
	itemCode: StyleRuleValue["itemCode"],
	observation: ClipObservation,
): string => {
	switch (itemCode) {
		case "duration":
			return `${observation.durationSeconds} 秒`;
		case "subtitle_position":
			return observation.subtitlePosition === null
				? "—"
				: positionLabel[observation.subtitlePosition];
		case "subtitle_chars_per_line":
			return observation.maxSubtitleCharsPerLine === null
				? "—"
				: `${observation.maxSubtitleCharsPerLine} 文字`;
	}
};

export type CheckCounts = Record<CheckFilter, number>;

export const countChecks = (
	rows: ReadonlyArray<ClipCheckRow>,
): CheckCounts => ({
	all: rows.length,
	match: rows.filter((row) => row.check.verdict === "match").length,
	fix: rows.filter((row) => row.check.verdict === "fix").length,
	undecided: rows.filter((row) => row.check.verdict === "undecided").length,
});

export const filterChecks = (
	rows: ReadonlyArray<ClipCheckRow>,
	filter: CheckFilter,
): ReadonlyArray<ClipCheckRow> =>
	filter === "all" ? rows : rows.filter((row) => row.check.verdict === filter);
