import { succeed, fail } from "../../result";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const getSourceMedia = async (
	d: { sourceMedia: SourceMediaRepository; grants: PermissionGrantRepository },
	i: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
) => {
	if (!(await allowed(i.actor, i.tenantId, "media", "view", d.grants)))
		return fail({ reason: "forbidden" as const });
	const v = await d.sourceMedia.findById(i.tenantId, i.sourceMediaId);
	return v ? succeed(v) : fail({ reason: "not_found" as const });
};
