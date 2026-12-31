import { succeed, fail } from "../../result";
import { registerSourceMedia as make } from "../../entity/sourceMedia";
import { organizationIdsFor } from "../helpers";
import { allowed, isTenantMismatch } from "../helpers";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { TenantRepository } from "../adapter-interface/repository/TenantRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const registerSourceMedia = async (
	d: {
		sourceMedia: SourceMediaRepository;
		tenants: TenantRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		name: string;
		durationSeconds: number;
		rightsConfirmed: boolean;
		now: string;
		contentType: "video/mp4" | "video/webm" | "video/quicktime";
	},
) => {
	if (isTenantMismatch(i.actor, i.tenantId))
		return fail({ reason: "not_found" as const });
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		i.actor.tenantUserId,
	]);
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"media",
			"register",
			d.grants,
			organizationIds.get(i.actor.tenantUserId) ?? [],
			i.actor.tenantUserId,
		))
	)
		return fail({ reason: "forbidden" as const });
	const t = await d.tenants.findById(i.tenantId);
	if (!t) return fail({ reason: "not_found" as const });
	const r = make({
		id: i.sourceMediaId,
		tenantId: i.tenantId,
		name: i.name,
		fileKey: `tenants/${i.tenantId}/source-media/${i.sourceMediaId}`,
		durationSeconds: i.durationSeconds,
		rightsConfirmed: i.rightsConfirmed,
		rightsConfirmedAt: i.rightsConfirmed ? i.now : null,
		contentType: i.contentType,
		registeredByTenantUserId: i.actor.tenantUserId,
		registeredAt: i.now,
		sourceMediaRetentionDays: t.sourceMediaRetentionDays,
	});
	if (!r.ok)
		return r.error.reason === "rights_not_confirmed"
			? fail({ reason: "rights_not_confirmed" as const })
			: fail({ reason: "invalid_input" as const, detail: r.error.reason });
	await d.sourceMedia.save(r.value);
	return succeed(r.value);
};
