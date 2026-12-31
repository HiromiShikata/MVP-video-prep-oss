import { succeed, fail } from "../../result";
import { allowed, isTenantMismatch } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const getSourceMedia = async (
	d: { sourceMedia: SourceMediaRepository; grants: PermissionGrantRepository },
	i: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
) => {
	const v = await d.sourceMedia.findById(i.tenantId, i.sourceMediaId);
	if (!v) return fail({ reason: "not_found" as const });
	if (isTenantMismatch(i.actor, i.tenantId))
		return fail({ reason: "not_found" as const });
	return (await allowed(
		i.actor,
		i.tenantId,
		"media",
		"view",
		d.grants,
		v.registeredByTenantUserId,
	))
		? succeed(v)
		: fail({ reason: "forbidden" as const });
};
