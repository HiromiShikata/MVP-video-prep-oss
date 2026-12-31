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
	insertIfAbsent(
		tenantId: string,
		clipCandidate: ClipCandidate,
	): Promise<boolean>;
	save(tenantId: string, clipCandidate: ClipCandidate): Promise<void>;
	countProposedBySourceMedia(
		tenantId: string,
	): Promise<ReadonlyMap<string, number>>;
}
