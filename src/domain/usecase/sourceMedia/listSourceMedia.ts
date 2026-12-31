import { succeed, fail } from "../../result";
import { allowed } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const listSourceMedia = async (
	d: { sourceMedia: SourceMediaRepository; grants: PermissionGrantRepository },
	i: { actor: PermissionActor; tenantId: string },
) =>
	!(await allowed(i.actor, i.tenantId, "media", "view", d.grants))
		? fail({ reason: "forbidden" as const })
		: succeed(await d.sourceMedia.findAll(i.tenantId));
