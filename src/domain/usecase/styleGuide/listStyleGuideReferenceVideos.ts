import { fail, succeed } from "../../result";
import { allowed, isTenantMismatch } from "../helpers";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";

export const listStyleGuideReferenceVideos = async (
	dependencies: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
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
	if (
		!(await allowed(
			input.actor,
			input.tenantId,
			"style_guide",
			"view",
			dependencies.grants,
			styleGuide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	return succeed(
		await dependencies.styleGuides.findReferenceVideos(styleGuide.id),
	);
};
