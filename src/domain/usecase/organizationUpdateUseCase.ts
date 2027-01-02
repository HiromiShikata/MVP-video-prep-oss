import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import { type DomainResult, fail, succeed } from "../result";
import { nameError } from "./managementHelpers";
import { requirePermission } from "./permissionRequire";
export const OrganizationUpdateUseCase =
	(d: { organizationRepository: OrganizationRepository }) =>
	async (input: {
		actor: PermissionActor;
		organizationId: string;
		name?: string;
		status?: Organization["status"];
	}): Promise<DomainResult<Organization, { reason: string }>> => {
		const found = await d.organizationRepository.findById(
			input.actor.tenantId,
			input.organizationId,
		);
		if (!found) return fail({ reason: "organization_target_not_found" });
		let current = found;
		if (input.name !== undefined && input.name.trim() !== current.name) {
			const p = requirePermission(input.actor, {
				permissionCode: "user_invitation",
				operation: "import",
				organizationIds: [current.id],
			});
			if (!p.ok) return fail({ reason: p.error });
			const name = input.name.trim();
			const error = nameError(name);
			if (error) return fail({ reason: error });
			if (
				(
					await d.organizationRepository.findByTenant(input.actor.tenantId)
				).some((row) => row.id !== current.id && row.name === name)
			)
				return fail({ reason: "name_duplicated" });
			current = { ...current, name };
		}
		if (input.status !== undefined) {
			if (input.status === current.status)
				return fail({
					reason:
						input.status === "active" ? "already_active" : "already_suspended",
				});
			const p = requirePermission(input.actor, {
				permissionCode: "user_invitation",
				operation: "suspend",
				organizationIds: [current.id],
			});
			if (!p.ok) return fail({ reason: p.error });
			current = { ...current, status: input.status };
		}
		await d.organizationRepository.save(current);
		return succeed(current);
	};
