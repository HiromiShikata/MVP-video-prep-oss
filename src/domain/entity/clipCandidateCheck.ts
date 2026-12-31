import type { StyleGuideRule, SubtitlePosition } from "./styleGuideRule";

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
			return observation.durationSeconds === value.targetSeconds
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
