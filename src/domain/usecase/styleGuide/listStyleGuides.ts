import { succeed, fail } from "../../result";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const listStyleGuides = async (
	d: { styleGuides: StyleGuideRepository; grants: PermissionGrantRepository },
	i: { actor: PermissionActor; tenantId: string },
) =>
	!(await allowed(i.actor, i.tenantId, "style_guide", "view", d.grants))
		? fail({ reason: "forbidden" as const })
		: succeed(await d.styleGuides.findAll(i.tenantId));
