import type { ApiListResponse } from "../../../api/apiClient";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import type { TranscriptSegment } from "../../../../../src/domain/entity/sourceMediaTranscript";

export type SourceMediaSummary = {
	id: string;
	name: string;
	durationSeconds: number;
};

/** `GET /api/tenants/{tenantId}/source-media/{id}/clip-candidates`. */
export type ClipCandidatesResponse = ApiListResponse<ClipCandidate> & {
	sourceMedia: SourceMediaSummary;
};

/**
 * `GET /api/tenants/{tenantId}/source-media/{id}/transcript`. The segments are a
 * list, so the server wraps them in the list shape `{ items, total }`.
 */
export type SourceMediaTranscriptResponse = {
	/** The media's processing state: transcription, then the candidates. */
	processingState: ProcessingState;
	segments: ApiListResponse<TranscriptSegment>;
};

/** Body of `PATCH /api/tenants/{tenantId}/clip-candidates/{id}` to adopt or exclude. */
export type ClipCandidateDecisionRequest = {
	action: "adopt" | "exclude";
};

/** Body of `PATCH /api/tenants/{tenantId}/clip-candidates/{id}` to correct the times. */
export type ClipCandidateRangeRequest = {
	action: "revise";
	startSeconds: number;
	endSeconds: number;
};

/** The PATCH body that adopts or excludes a candidate. */
export const decisionBody = (
	decision: "adopt" | "exclude",
): ClipCandidateDecisionRequest => ({ action: decision });

/** The PATCH body that corrects the times of a candidate. */
export const rangeBody = (range: {
	startSeconds: number;
	endSeconds: number;
}): ClipCandidateRangeRequest => ({
	action: "revise",
	startSeconds: range.startSeconds,
	endSeconds: range.endSeconds,
});
