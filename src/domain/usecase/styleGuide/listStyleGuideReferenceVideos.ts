import { fail, succeed } from "../../result";
import { allowed, isTenantMismatch, organizationIdsFor } from "../helpers";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";

export const listStyleGuideReferenceVideos = async (
	dependencies: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
	},
) => {
	const styleGuide = await dependencies.styleGuides.findById(
		input.tenantId,
		input.styleGuideId,
	);
	if (!styleGuide || isTenantMismatch(input.actor, input.tenantId))
		return fail({ reason: "not_found" as const });
	const organizationIds = await organizationIdsFor(
		dependencies.tenantUserOrganizations,
		[styleGuide.createdByTenantUserId ?? ""],
	);
	if (
		!(await allowed(
			input.actor,
			input.tenantId,
			"media",
			"view",
			dependencies.grants,
			organizationIds.get(styleGuide.createdByTenantUserId ?? "") ?? [],
			styleGuide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	return succeed(
		await dependencies.styleGuides.findReferenceVideos(styleGuide.id),
	);
};
