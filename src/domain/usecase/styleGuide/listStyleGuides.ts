import { succeed, fail } from "../../result";
import { isTenantMismatch } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const listStyleGuides = async (
	d: { styleGuides: StyleGuideRepository; grants: PermissionGrantRepository },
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
				(g) =>
					g.permissionCode === "style_guide" && g.operations.includes("view"),
			))
	)
		return fail({ reason: "forbidden" as const });
	const all = await d.styleGuides.findAll(i.tenantId);
	const visible =
		i.actor.isSuperAdmin ||
		!access.some(
			(g) => g.permissionCode === "style_guide" && g.visibleScope === "own",
		)
			? all
			: all.filter((g) => g.createdByTenantUserId === i.actor.tenantUserId);
	return succeed(visible);
};
