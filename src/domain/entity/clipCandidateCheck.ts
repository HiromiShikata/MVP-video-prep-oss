import type {
	StyleGuideRule,
	StyleRuleValue,
	SubtitlePosition,
} from "./styleGuideRule";

export type CheckVerdict = "match" | "fix" | "undecided";

export type ClipObservation = {
	durationSeconds: number;
	subtitlePosition: SubtitlePosition | null;
	maxSubtitleCharsPerLine: number | null;
};

export type ClipCandidateCheck = {
	id: string;
	clipCandidateId: string;
	styleGuideId: string;
	itemCode: StyleGuideRule["value"]["itemCode"];
	verdict: CheckVerdict;
};

/** One criterion of a check run: the rule as it was when checked, what the candidate showed, and the verdict. */
export type ClipCheckRow = {
	check: ClipCandidateCheck;
	rule: StyleRuleValue | null;
	observation: ClipObservation;
};

/** The stored result of the latest check run of a clip candidate. */
export type ClipCheckRun = {
	styleGuide: { id: string; name: string };
	items: readonly ClipCheckRow[];
};

export const judgeCheckVerdict = (
	rule: StyleGuideRule,
	observation: ClipObservation,
): CheckVerdict => {
	if (rule.status === "draft") {
		return "undecided";
	}
	const value = rule.value;
	switch (value.itemCode) {
		case "duration":
			return observation.durationSeconds <= value.targetSeconds
				? "match"
				: "fix";
		case "subtitle_position":
			if (observation.subtitlePosition === null) {
				return "undecided";
			}
			return observation.subtitlePosition === value.position ? "match" : "fix";
		case "subtitle_chars_per_line":
			if (observation.maxSubtitleCharsPerLine === null) {
				return "undecided";
			}
			return observation.maxSubtitleCharsPerLine <= value.maxCharsPerLine
				? "match"
				: "fix";
	}
};
