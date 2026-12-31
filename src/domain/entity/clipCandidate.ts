import { type DomainResult, fail, succeed } from "../result";

export type ClipCandidateStatus = "proposed" | "adopted" | "excluded";

export type ClipCandidate = {
	id: string;
	sourceMediaId: string;
	startSeconds: number;
	endSeconds: number;
	title: string;
	reason: string;
	status: ClipCandidateStatus;
};

export type ClipRange = { startSeconds: number; endSeconds: number };

export type ClipRangeError =
	| { reason: "not_finite" }
	| { reason: "start_negative" }
	| { reason: "end_not_after_start" }
	| { reason: "end_beyond_source" };

export const validateClipRange = (
	range: ClipRange,
	sourceDurationSeconds: number,
): DomainResult<ClipRange, ClipRangeError> => {
	if (
		![range.startSeconds, range.endSeconds, sourceDurationSeconds].every(
			Number.isFinite,
		)
	) {
		return fail({ reason: "not_finite" });
	}
	if (range.startSeconds < 0) {
		return fail({ reason: "start_negative" });
	}
	if (range.endSeconds <= range.startSeconds) {
		return fail({ reason: "end_not_after_start" });
	}
	if (range.endSeconds > sourceDurationSeconds) {
		return fail({ reason: "end_beyond_source" });
	}
	return succeed(range);
};

export type ClipCandidateInput = Omit<ClipCandidate, "status"> & {
	sourceDurationSeconds: number;
};

export type ClipCandidateError = ClipRangeError | { reason: "title_empty" };

export const createClipCandidate = (
	input: ClipCandidateInput,
): DomainResult<ClipCandidate, ClipCandidateError> => {
	if (input.title.trim() === "") {
		return fail({ reason: "title_empty" });
	}
	const range = validateClipRange(input, input.sourceDurationSeconds);
	if (!range.ok) {
		return range;
	}
	return succeed({
		id: input.id,
		sourceMediaId: input.sourceMediaId,
		startSeconds: input.startSeconds,
		endSeconds: input.endSeconds,
		title: input.title,
		reason: input.reason,
		status: "proposed",
	});
};

export const reviseClipCandidateRange = (
	candidate: ClipCandidate,
	range: ClipRange,
	sourceDurationSeconds: number,
): DomainResult<ClipCandidate, ClipRangeError> => {
	const valid = validateClipRange(range, sourceDurationSeconds);
	if (!valid.ok) {
		return valid;
	}
	return succeed({
		...candidate,
		startSeconds: range.startSeconds,
		endSeconds: range.endSeconds,
	});
};

export type ClipCandidateDecision = "adopt" | "exclude";

export const decideClipCandidate = (
	candidate: ClipCandidate,
	decision: ClipCandidateDecision,
): DomainResult<
	ClipCandidate,
	{ reason: "already_in_status"; status: ClipCandidateStatus }
> => {
	const next: ClipCandidateStatus =
		decision === "adopt" ? "adopted" : "excluded";
	return candidate.status === next
		? fail({ reason: "already_in_status", status: candidate.status })
		: succeed({ ...candidate, status: next });
};
