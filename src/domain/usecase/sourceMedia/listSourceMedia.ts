import { succeed, fail } from "../../result";
import { allowed, isTenantMismatch, organizationIdsFor } from "../helpers";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";

export type SourceMediaListItem = SourceMedia & {
	proposedClipCandidateCount: number;
	fixCheckCount: number;
};

export const listSourceMedia = async (
	d: {
		sourceMedia: SourceMediaRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
		clipCandidates: Pick<ClipCandidateRepository, "countProposedBySourceMedia">;
		checks: Pick<ClipCandidateCheckRepository, "countFixItemsBySourceMedia">;
	},
	i: { actor: PermissionActor; tenantId: string },
) => {
	if (isTenantMismatch(i.actor, i.tenantId))
		return fail({ reason: "not_found" as const });
	const access = await d.grants.findByTenantUser(
		i.actor.tenantId,
		i.actor.tenantUserId,
	);
	if (
		i.actor.tenantUserStatus === "suspended" ||
		(!i.actor.isSuperAdmin &&
			!access.some(
				(g) => g.permissionCode === "media" && g.operations.includes("view"),
			))
	)
		return fail({ reason: "forbidden" as const });
	const all = await d.sourceMedia.findAll(i.tenantId);
	const proposedByMedia = await d.clipCandidates.countProposedBySourceMedia(
		i.tenantId,
	);
	const fixByMedia = await d.checks.countFixItemsBySourceMedia(i.tenantId);
	const organizations = await organizationIdsFor(
		d.tenantUserOrganizations,
		all.map((sourceMedia) => sourceMedia.registeredByTenantUserId),
	);
	const visibility = await Promise.all(
		all.map((sourceMedia) =>
			allowed(
				i.actor,
				i.tenantId,
				"media",
				"view",
				d.grants,
				organizations.get(sourceMedia.registeredByTenantUserId) ?? [],
				sourceMedia.registeredByTenantUserId,
			),
		),
	);
	const items: SourceMediaListItem[] = all
		.filter((_sourceMedia, index) => visibility[index])
		.map((sourceMedia) => ({
			...sourceMedia,
			proposedClipCandidateCount: proposedByMedia.get(sourceMedia.id) ?? 0,
			fixCheckCount: fixByMedia.get(sourceMedia.id) ?? 0,
		}));
	return succeed(items);
};
