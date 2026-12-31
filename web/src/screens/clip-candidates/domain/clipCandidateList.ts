import type {
	ClipCandidate,
	ClipCandidateStatus,
} from "../../../../../src/domain/entity/clipCandidate";

export type ClipCandidateTabItem = {
	key: ClipCandidateStatus;
	label: string;
};

/** The three tabs of the list, in display order. */
export const clipCandidateTabs: ReadonlyArray<ClipCandidateTabItem> = [
	{ key: "proposed", label: "確認待ち" },
	{ key: "adopted", label: "採用" },
	{ key: "excluded", label: "除外" },
];

export type ClipCandidateStatusBadge = {
	tone: "pending" | "success" | "neutral";
	label: string;
};

export const clipCandidateStatusBadge = (
	status: ClipCandidateStatus,
): ClipCandidateStatusBadge => {
	switch (status) {
		case "proposed":
			return { tone: "pending", label: "確認待ち" };
		case "adopted":
			return { tone: "success", label: "採用" };
		case "excluded":
			return { tone: "neutral", label: "除外" };
	}
};

export const filterClipCandidatesByStatus = (
	candidates: ReadonlyArray<ClipCandidate>,
	status: ClipCandidateStatus,
): ReadonlyArray<ClipCandidate> =>
	candidates.filter((candidate) => candidate.status === status);

/** The decisions a candidate in this status can still take. */
export const clipCandidateDecisions = (
	status: ClipCandidateStatus,
): ReadonlyArray<"adopt" | "exclude"> => {
	switch (status) {
		case "proposed":
			return ["adopt", "exclude"];
		case "adopted":
			return ["exclude"];
		case "excluded":
			return ["adopt"];
	}
};
