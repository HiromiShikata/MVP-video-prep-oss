import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { ClipChecksResponse } from "../../domain/api";

const checksPath = (tenantId: string, clipCandidateId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/clip-candidates/${encodeURIComponent(clipCandidateId)}/checks`;

/** Loads `GET .../clip-candidates/{id}/checks`. */
export const useClipChecks = (tenantId: string, clipCandidateId: string) =>
	useApiResource<ClipChecksResponse>(
		checksPath(tenantId, clipCandidateId),
		"照合の結果を読み込めませんでした。",
	);

/** Runs the check of one clip candidate against the style guide. */
export const useClipCheckRun = (tenantId: string, clipCandidateId: string) => ({
	runChecks: () =>
		browserApiClient.request<ClipChecksResponse>({
			method: "POST",
			path: checksPath(tenantId, clipCandidateId),
		}),
});
