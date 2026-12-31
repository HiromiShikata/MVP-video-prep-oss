import type { PermissionActor } from "../../entity/permissionDecision";
import { succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	mediaOrganizationIds,
	organizationIdsOfMediaRegistrants,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";

export type ClipDashboard = {
	proposedClipCandidateCount: number;
	fixCheckCount: number;
	failedSourceMediaCount: number;
	failedExportCount: number;
};

export const getClipDashboard = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		clipCandidates: Pick<ClipCandidateRepository, "countProposedBySourceMedia">;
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
	const organizations = await organizationIdsOfMediaRegistrants(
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
			organizationIds: mediaOrganizationIds(organizations, media),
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
		const media = allMedia.find((item) => item.id === job.sourceMediaId);
		if (
			media &&
			job.status.kind === "failed" &&
			permitMediaAccess({
				actor: input.actor,
				tenantId: input.tenantId,
				permissionCode: "export",
				operation: "view",
				createdByTenantUserId: media.registeredByTenantUserId,
				organizationIds: mediaOrganizationIds(organizations, media),
			})
		) {
			dashboard.failedExportCount += 1;
		}
	}
	return succeed(dashboard);
};
