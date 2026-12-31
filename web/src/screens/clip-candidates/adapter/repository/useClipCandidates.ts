import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { ClipCandidate } from "../../../../../../src/domain/entity/clipCandidate";
import type {
	ClipCandidateDecisionRequest,
	ClipCandidateRangeRequest,
	ClipCandidatesResponse,
	SourceMediaTranscriptResponse,
} from "../../domain/api";

const sourceMediaPath = (tenantId: string, sourceMediaId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}`;

/** Loads the candidates of one source media, with the media's name and length. */
export const useClipCandidates = (tenantId: string, sourceMediaId: string) =>
	useApiResource<ClipCandidatesResponse>(
		`${sourceMediaPath(tenantId, sourceMediaId)}/clip-candidates`,
		"切り抜き候補を読み込めませんでした。",
	);

/** Loads the transcript of one source media. */
export const useSourceMediaTranscript = (
	tenantId: string,
	sourceMediaId: string,
) =>
	useApiResource<SourceMediaTranscriptResponse>(
		`${sourceMediaPath(tenantId, sourceMediaId)}/transcript`,
		"文字起こしを読み込めませんでした。",
	);

const clipCandidatePath = (tenantId: string, clipCandidateId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/clip-candidates/${encodeURIComponent(clipCandidateId)}`;

/** The changes a user makes on the candidates of one source media. */
export const useClipCandidateChanges = (
	tenantId: string,
	sourceMediaId: string,
) => ({
	createCandidates: () =>
		browserApiClient.request<ClipCandidatesResponse>({
			method: "POST",
			path: `${sourceMediaPath(tenantId, sourceMediaId)}/clip-candidates`,
		}),
	decideCandidate: (clipCandidateId: string, decision: "adopt" | "exclude") =>
		browserApiClient.request<ClipCandidate>({
			method: "PATCH",
			path: clipCandidatePath(tenantId, clipCandidateId),
			body: { decision } satisfies ClipCandidateDecisionRequest,
		}),
	reviseCandidateRange: (
		clipCandidateId: string,
		range: ClipCandidateRangeRequest,
	) =>
		browserApiClient.request<ClipCandidate>({
			method: "PATCH",
			path: clipCandidatePath(tenantId, clipCandidateId),
			body: range,
		}),
});
