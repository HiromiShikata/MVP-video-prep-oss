import type { ClipCandidateCheck } from "../../../entity/clipCandidateCheck";

export interface ClipCandidateCheckRepository {
	replaceForStyleGuide(
		tenantId: string,
		clipCandidateId: string,
		styleGuideId: string,
		checks: readonly ClipCandidateCheck[],
	): Promise<void>;
	findByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<readonly ClipCandidateCheck[]>;
}
