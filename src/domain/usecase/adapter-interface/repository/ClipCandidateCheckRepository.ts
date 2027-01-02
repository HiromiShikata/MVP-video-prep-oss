import type { ClipCheckRun } from "../../../entity/clipCandidateCheck";

export interface ClipCandidateCheckRepository {
	replaceForClipCandidate(
		tenantId: string,
		clipCandidateId: string,
		run: ClipCheckRun,
	): Promise<void>;
	findRunByClipCandidate(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipCheckRun | null>;
	countFixItemsBySourceMedia(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>>;
}
