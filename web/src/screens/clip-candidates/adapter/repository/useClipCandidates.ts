import { browserApiClient } from "../../../../api/browserApiClient";
import { rerunSourceMediaTranscript } from "../../../../api/sourceMediaTranscript";
import { useApiResource } from "../../../../api/useApiResource";
import type { ClipCandidate } from "../../../../../../src/domain/entity/clipCandidate";
import { isProcessingActive } from "../../../../../../src/domain/entity/processingState";
import {
	decisionBody,
	rangeBody,
	type ClipCandidatesResponse,
	type SourceMediaTranscriptResponse,
} from "../../domain/api";

const sourceMediaPath = (tenantId: string, sourceMediaId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}`;

/**
 * Loads the candidates of one source media, with the media's name and length.
 * While `isProcessing` holds, the candidates are read again every five seconds.
 */
export const useClipCandidates = (
	tenantId: string,
	sourceMediaId: string,
	isProcessing: boolean,
) =>
	useApiResource<ClipCandidatesResponse>(
		`${sourceMediaPath(tenantId, sourceMediaId)}/clip-candidates`,
		"切り抜き候補を読み込めませんでした。",
		{ pollWhile: () => isProcessing },
	);

/**
 * Loads the transcript of one source media with its processing state (the
 * transcription status). While the state is waiting or processing, it is read
 * again every five seconds.
 */
export const useSourceMediaTranscript = (
	tenantId: string,
	sourceMediaId: string,
) =>
	useApiResource<SourceMediaTranscriptResponse>(
		`${sourceMediaPath(tenantId, sourceMediaId)}/transcript`,
		"文字起こしを読み込めませんでした。",
		{ pollWhile: (data) => isProcessingActive(data.processingState) },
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
			body: decisionBody(decision),
		}),
	rerunTranscript: () => rerunSourceMediaTranscript(tenantId, sourceMediaId),
	reviseCandidateRange: (
		clipCandidateId: string,
		range: { startSeconds: number; endSeconds: number },
	) =>
		browserApiClient.request<ClipCandidate>({
			method: "PATCH",
			path: clipCandidatePath(tenantId, clipCandidateId),
			body: rangeBody(range),
		}),
});
