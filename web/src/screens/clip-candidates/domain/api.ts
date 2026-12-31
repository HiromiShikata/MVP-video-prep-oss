import type { ApiListResponse } from "../../../api/apiClient";
import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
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

/** `GET /api/tenants/{tenantId}/source-media/{id}/transcript`. */
export type SourceMediaTranscriptResponse = {
	segments: ReadonlyArray<TranscriptSegment>;
};

/** Body of `PATCH /api/tenants/{tenantId}/clip-candidates/{id}` to adopt or exclude. */
export type ClipCandidateDecisionRequest = {
	decision: "adopt" | "exclude";
};

/** Body of `PATCH /api/tenants/{tenantId}/clip-candidates/{id}` to correct the times. */
export type ClipCandidateRangeRequest = {
	startSeconds: number;
	endSeconds: number;
};
