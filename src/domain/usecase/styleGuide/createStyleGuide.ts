import { succeed, fail } from "../../result";
import { createStyleGuide as make } from "../../entity/styleGuide";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { UseCaseError } from "../UseCaseError";
export const createStyleGuide = async (
	d: {
		styleGuides: StyleGuideRepository;
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		name: string;
		now: string;
	},
) => {
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		i.actor.tenantUserId,
	]);
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"style_guide",
			"create",
			d.grants,
			organizationIds.get(i.actor.tenantUserId) ?? [],
			i.actor.tenantUserId,
		))
	)
		return fail<UseCaseError>({ reason: "forbidden" });
	const r = make({
		id: i.styleGuideId,
		tenantId: i.tenantId,
		name: i.name,
		updatedAt: i.now,
		createdByTenantUserId: i.actor.tenantUserId,
	});
	if (!r.ok)
		return fail<UseCaseError>({
			reason: "invalid_input",
			detail: r.error.reason,
		});
	await d.styleGuides.save(r.value);
	return succeed(r.value);
};
