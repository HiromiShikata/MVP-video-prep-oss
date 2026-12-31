import type { PermissionActor } from "../../entity/permissionDecision";
import { succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { InvitationCountRepository } from "../adapter-interface/repository/InvitationCountRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	mediaOrganizationIds,
	organizationIdsOfMediaRegistrants,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";

export type ClipDashboard = {
	candidatesToConfirm: number;
	itemsToFix: number;
	exportsWaitingOrFailed: number;
	failedExportCount: number;
	expiredInvitations: number;
};

export const getClipDashboard = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		clipCandidates: ClipCandidateRepository;
		checks: ClipCandidateCheckRepository;
		exportJobs: ClipExportJobRepository;
		invitations: InvitationCountRepository;
		tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	},
	input: { actor: PermissionActor; tenantId: string; now: string },
): Promise<DomainResult<ClipDashboard, ClipUseCaseError>> => {
	const dashboard: ClipDashboard = {
		candidatesToConfirm: 0,
		itemsToFix: 0,
		exportsWaitingOrFailed: 0,
		failedExportCount: 0,
		expiredInvitations: 0,
	};
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const organizations = await organizationIdsOfMediaRegistrants(
		{ tenantUserOrganizations: deps.tenantUserOrganizations },
		allMedia,
	);
	const visibleMediaIds = new Set<string>();
	for (const media of allMedia) {
		if (
			permitMediaAccess({
				actor: input.actor,
				tenantId: input.tenantId,
				permissionCode: "media",
				operation: "view",
				createdByTenantUserId: media.registeredByTenantUserId,
				organizationIds: mediaOrganizationIds(organizations, media),
			})
		) {
			visibleMediaIds.add(media.id);
		}
	}
	for (const mediaId of visibleMediaIds) {
		const candidates = await deps.clipCandidates.findBySourceMedia(
			input.tenantId,
			mediaId,
		);
		dashboard.candidatesToConfirm += candidates.filter(
			(candidate) => candidate.status === "proposed",
		).length;
		for (const candidate of candidates) {
			const run = await deps.checks.findRunByClipCandidate(
				input.tenantId,
				candidate.id,
			);
			dashboard.itemsToFix += (run?.items ?? []).filter(
				(item) => item.check.verdict === "fix",
			).length;
		}
	}
	for (const job of await deps.exportJobs.findAll(input.tenantId)) {
		const media = allMedia.find((item) => item.id === job.sourceMediaId);
		const waitingOrFailed =
			job.status.kind === "processing" || job.status.kind === "failed";
		if (
			media &&
			waitingOrFailed &&
			permitMediaAccess({
				actor: input.actor,
				tenantId: input.tenantId,
				permissionCode: "export",
				operation: "view",
				createdByTenantUserId: media.registeredByTenantUserId,
				organizationIds: mediaOrganizationIds(organizations, media),
			})
		) {
			dashboard.exportsWaitingOrFailed += 1;
			if (job.status.kind === "failed") dashboard.failedExportCount += 1;
		}
	}
	if (
		permitMediaAccess({
			actor: input.actor,
			tenantId: input.tenantId,
			permissionCode: "user_invitation",
			operation: "view",
			createdByTenantUserId: null,
			organizationIds: [],
		})
	) {
		dashboard.expiredInvitations = await deps.invitations.countExpired(
			input.tenantId,
			input.now,
		);
	}
	return succeed(dashboard);
};
