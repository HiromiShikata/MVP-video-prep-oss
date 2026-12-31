import { succeed, fail } from "../../result";
import { allowed, isTenantMismatch } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const getStyleGuide = async (
	d: { styleGuides: StyleGuideRepository; grants: PermissionGrantRepository },
	i: { actor: PermissionActor; tenantId: string; styleGuideId: string },
) => {
	const v = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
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
			v.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	return succeed(v);
};
