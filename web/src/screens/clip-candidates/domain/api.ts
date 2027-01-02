import type { ApiListResponse } from "../../../api/apiClient";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import type { TranscriptSegment } from "../../../../../src/domain/entity/sourceMediaTranscript";

export type SourceMediaSummary = {
	id: string;
	name: string;
	durationSeconds: number;
};

export type ClipCandidatesResponse = ApiListResponse<ClipCandidate> & {
	sourceMedia: SourceMediaSummary;
};

export type SourceMediaTranscriptResponse = {
	processingState: ProcessingState;
	segments: ApiListResponse<TranscriptSegment>;
};

export type ClipCandidateDecisionRequest = {
	action: "adopt" | "exclude";
};

export type ClipCandidateRangeRequest = {
	action: "revise";
	startSeconds: number;
	endSeconds: number;
};

export const decisionBody = (
	decision: "adopt" | "exclude",
): ClipCandidateDecisionRequest => ({ action: decision });

export const rangeBody = (range: {
	startSeconds: number;
	endSeconds: number;
}): ClipCandidateRangeRequest => ({
	action: "revise",
	startSeconds: range.startSeconds,
	endSeconds: range.endSeconds,
});
