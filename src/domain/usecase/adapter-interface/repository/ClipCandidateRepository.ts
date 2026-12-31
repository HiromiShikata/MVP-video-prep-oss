import type { ClipCandidate } from "../../../entity/clipCandidate";

export interface ClipCandidateRepository {
	findById(
		tenantId: string,
		clipCandidateId: string,
	): Promise<ClipCandidate | null>;
	findBySourceMedia(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly ClipCandidate[]>;
	save(clipCandidate: ClipCandidate): Promise<void>;
}
