import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import { type DomainResult, fail, succeed } from "../result";
import { nameError } from "./managementHelpers";
import { requirePermission } from "./permissionRequire";
export type OrganizationCreateDependencies = {
	organizationRepository: OrganizationRepository;
	idGenerator: IdGenerator;
};
export const OrganizationCreateUseCase =
	(d: OrganizationCreateDependencies) =>
	async (input: {
		actor: PermissionActor;
		name: string;
	}): Promise<DomainResult<Organization, { reason: string }>> => {
		const permission = requirePermission(input.actor, {
			permissionCode: "user_invitation",
			operation: "import",
			organizationIds: [],
		});
		if (!permission.ok) return fail({ reason: permission.error });
		const name = input.name.trim();
		const error = nameError(name);
		if (error) return fail({ reason: error });
		if (
			(await d.organizationRepository.findByTenant(input.actor.tenantId)).some(
				(row) => row.name === name,
			)
		)
			return fail({ reason: "name_duplicated" });
		const organization = {
			id: d.idGenerator.generate(),
			tenantId: input.actor.tenantId,
			name,
			status: "active" as const,
		};
		await d.organizationRepository.save(organization);
		return succeed(organization);
	};
