import { succeed, fail } from "../../result";
import { organizationIdsFor } from "../helpers";
import { allowed, isTenantMismatch } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const getStyleGuide = async (
	d: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: { actor: PermissionActor; tenantId: string; styleGuideId: string },
) => {
	const v = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		v?.createdByTenantUserId ?? "",
	]);
	if (!v) return fail({ reason: "not_found" as const });
	if (isTenantMismatch(i.actor, i.tenantId))
		return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"style_guide",
			"view",
			d.grants,
			organizationIds.get(v?.createdByTenantUserId ?? "") ?? [],
			v.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	return succeed(v);
};
