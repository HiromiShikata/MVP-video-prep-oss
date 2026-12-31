import { succeed, fail } from "../../result";
import { allowed, isTenantMismatch, organizationIdsFor } from "../helpers";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
export const listSourceMedia = async (
	d: {
		sourceMedia: SourceMediaRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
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
				(g) => g.permissionCode === "media" && g.operations.includes("view"),
			))
	)
		return fail({ reason: "forbidden" as const });
	const all = await d.sourceMedia.findAll(i.tenantId);
	const organizations = await organizationIdsFor(
		d.tenantUserOrganizations,
		all.map((sourceMedia) => sourceMedia.registeredByTenantUserId),
	);
	const visibility = await Promise.all(
		all.map((sourceMedia) =>
			allowed(
				i.actor,
				i.tenantId,
				"media",
				"view",
				d.grants,
				organizations.get(sourceMedia.registeredByTenantUserId) ?? [],
				sourceMedia.registeredByTenantUserId,
			),
		),
	);
	return succeed(all.filter((_sourceMedia, index) => visibility[index]));
};
