import type { PermissionActor } from "../../entity/permissionDecision";
import { succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	isExportJobVisible,
	organizationIdsByMediaId,
	type ExportVisibilityDependencies,
} from "./exportClipFile";
import type { MediaOrganizationDependencies } from "./mediaOrganizations";

export type ClipDashboard = {
	proposedClipCandidateCount: number;
	fixCheckCount: number;
	failedSourceMediaCount: number;
	failedExportCount: number;
};

export const getClipDashboard = async (
	deps: ExportVisibilityDependencies & {
		clipCandidates: Pick<
			ClipCandidateRepository,
			"countProposedBySourceMedia" | "findById"
		>;
		checks: Pick<ClipCandidateCheckRepository, "countFixItemsBySourceMedia">;
		exportJobs: ClipExportJobRepository;
		tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	},
	input: { actor: PermissionActor; tenantId: string },
): Promise<DomainResult<ClipDashboard, ClipUseCaseError>> => {
	const dashboard: ClipDashboard = {
		proposedClipCandidateCount: 0,
		fixCheckCount: 0,
		failedSourceMediaCount: 0,
		failedExportCount: 0,
	};
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const organizationIdsByMedia = await organizationIdsByMediaId(
		{ tenantUserOrganizations: deps.tenantUserOrganizations },
		allMedia,
	);
	const proposedByMedia = await deps.clipCandidates.countProposedBySourceMedia(
		input.tenantId,
	);
	const fixByMedia = await deps.checks.countFixItemsBySourceMedia(
		input.tenantId,
	);
	for (const media of allMedia) {
		const visible = permitMediaAccess({
			actor: input.actor,
			tenantId: input.tenantId,
			permissionCode: "media",
			operation: "view",
			createdByTenantUserId: media.registeredByTenantUserId,
			organizationIds: organizationIdsByMedia.get(media.id) ?? [],
		});
		if (!visible) {
			continue;
		}
		dashboard.proposedClipCandidateCount += proposedByMedia.get(media.id) ?? 0;
		dashboard.fixCheckCount += fixByMedia.get(media.id) ?? 0;
		if (media.processingState.kind === "failed") {
			dashboard.failedSourceMediaCount += 1;
		}
	}
	for (const job of await deps.exportJobs.findAll(input.tenantId)) {
		if (
			job.status.kind === "failed" &&
			(await isExportJobVisible(deps, input, job, organizationIdsByMedia))
		) {
			dashboard.failedExportCount += 1;
		}
	}
	return succeed(dashboard);
};
