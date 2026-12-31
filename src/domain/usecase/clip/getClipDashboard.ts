import type { PermissionActor } from "../../entity/permissionDecision";
import { succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";

export type ClipDashboard = {
	proposedCandidateCount: number;
	fixCheckCount: number;
	failedProcessingCount: number;
};

export const getClipDashboard = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		clipCandidates: ClipCandidateRepository;
		checks: ClipCandidateCheckRepository;
	},
	input: { actor: PermissionActor; tenantId: string },
): Promise<DomainResult<ClipDashboard, ClipUseCaseError>> => {
	const dashboard: ClipDashboard = {
		proposedCandidateCount: 0,
		fixCheckCount: 0,
		failedProcessingCount: 0,
	};
	const mediaItems = await deps.sourceMedia.findAll(input.tenantId);
	for (const media of mediaItems) {
		const allowed = permitMediaAccess({
			actor: input.actor,
			tenantId: input.tenantId,
			permissionCode: "media",
			operation: "view",
			createdByTenantUserId: media.registeredByTenantUserId,
		});
		if (!allowed) {
			continue;
		}
		if (media.processingState.kind === "failed") {
			dashboard.failedProcessingCount += 1;
		}
		const candidates = await deps.clipCandidates.findBySourceMedia(
			input.tenantId,
			media.id,
		);
		dashboard.proposedCandidateCount += candidates.filter(
			(candidate) => candidate.status === "proposed",
		).length;
		for (const candidate of candidates) {
			const checks = await deps.checks.findByClipCandidate(
				input.tenantId,
				candidate.id,
			);
			dashboard.fixCheckCount += checks.filter(
				(check) => check.verdict === "fix",
			).length;
		}
	}
	return succeed(dashboard);
};
