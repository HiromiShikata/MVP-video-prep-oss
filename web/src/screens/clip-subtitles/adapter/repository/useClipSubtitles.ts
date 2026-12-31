import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type {
	ClipSubtitleSaveRequest,
	ClipSubtitlesResponse,
} from "../../domain/api";

const subtitlesPath = (tenantId: string, clipCandidateId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/clip-candidates/${encodeURIComponent(clipCandidateId)}/subtitles`;

/** Loads `GET .../clip-candidates/{id}/subtitles`. */
export const useClipSubtitles = (tenantId: string, clipCandidateId: string) =>
	useApiResource<ClipSubtitlesResponse>(
		subtitlesPath(tenantId, clipCandidateId),
		"字幕を読み込めませんでした。",
	);

/** The changes a user makes on the subtitles of one clip candidate. */
export const useClipSubtitleChanges = (
	tenantId: string,
	clipCandidateId: string,
) => ({
	createDraft: () =>
		browserApiClient.request<ClipSubtitlesResponse>({
			method: "POST",
			path: subtitlesPath(tenantId, clipCandidateId),
		}),
	saveLines: (request: ClipSubtitleSaveRequest) =>
		browserApiClient.request<ClipSubtitlesResponse>({
			method: "PATCH",
			path: subtitlesPath(tenantId, clipCandidateId),
			body: request,
		}),
});
