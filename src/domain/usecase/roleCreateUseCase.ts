import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import type {
	PermissionCode,
	PermissionOperation,
	VisibleScope,
} from "../entity/permission";
import { createRolePermission } from "../entity/rolePermission";
import { assignRoleOrganization } from "../entity/roleOrganization";
import { type DomainResult, fail, succeed } from "../result";
import { nameError } from "./managementHelpers";
import { requirePermission } from "./permissionRequire";
import { rolesWithinActor } from "./permissionWithinActor";
export type RoleInputPermission = {
	permissionCode: PermissionCode;
	operations: readonly PermissionOperation[];
	visibleScope: VisibleScope;
};
export type RoleView = {
	id: string;
	tenantId: string;
	name: string;
	kind: "owner" | "custom";
	permissions: RoleInputPermission[];
	organizationIds: string[];
	memberCount?: number;
};
const build = async (
	d: {
		organizationRepository: OrganizationRepository;
		idGenerator: IdGenerator;
	},
	actor: PermissionActor,
	roleId: string,
	name: string,
	permissions: readonly RoleInputPermission[],
	organizationIds: readonly string[],
): Promise<
	DomainResult<
		{
			role: import("../entity/role").Role;
			permissions: import("../entity/rolePermission").RolePermission[];
			organizations: import("../entity/roleOrganization").RoleOrganization[];
		},
		{ reason: string }
	>
> => {
	const nameIssue = nameError(name);
	if (nameIssue) return fail({ reason: nameIssue });
	if (
		permissions.some(
			(p, i) =>
				permissions.findIndex((q) => q.permissionCode === p.permissionCode) !==
				i,
		)
	)
		return fail({ reason: "invalid_role_permission" });
	const role = {
		id: roleId,
		tenantId: actor.tenantId,
		name,
		kind: "custom" as const,
	};
	const rows = [];
	for (const permission of permissions) {
		const result = createRolePermission(role, {
			id: d.idGenerator.generate(),
			roleId,
			...permission,
		});
		if (!result.ok) return fail({ reason: "invalid_role_permission" });
		rows.push(result.value);
	}
	if (
		permissions.some((p) => p.visibleScope === "organization") &&
		organizationIds.length === 0
	)
		return fail({ reason: "organization_scope_empty" });
	const orgRows = [];
	for (const id of organizationIds) {
		const organization = await d.organizationRepository.findById(
			actor.tenantId,
			id,
		);
		if (!organization || organization.status === "suspended")
			return fail({ reason: "organization_not_found" });
		const result = assignRoleOrganization(
			d.idGenerator.generate(),
			role,
			organization,
		);
		if (!result.ok) return fail({ reason: "organization_not_found" });
		orgRows.push(result.value);
	}
	return succeed({ role, permissions: rows, organizations: orgRows });
};
export const RoleCreateUseCase =
	(d: {
		roleRepository: RoleRepository;
		organizationRepository: OrganizationRepository;
		idGenerator: IdGenerator;
	}) =>
	async (input: {
		actor: PermissionActor;
		name: string;
		permissions: readonly RoleInputPermission[];
		organizationIds: readonly string[];
	}): Promise<DomainResult<RoleView, { reason: string }>> => {
		const p = requirePermission(input.actor, {
			permissionCode: "role_permission",
			operation: "create",
			organizationIds: [],
		});
		if (!p.ok) return fail({ reason: p.error });
		const built = await build(
			d,
			input.actor,
			d.idGenerator.generate(),
			input.name.trim(),
			input.permissions,
			input.organizationIds,
		);
		if (!built.ok) return built;
		if (
			!rolesWithinActor(
				input.actor,
				built.value.permissions.map((row) => ({
					permissionCode: row.permissionCode,
					operations: row.operations,
					visibleScope: row.visibleScope,
					organizationIds: built.value.organizations.map(
						(org) => org.organizationId,
					),
				})),
			)
		)
			return fail({ reason: "wider_than_own_permission" });
		await d.roleRepository.saveDefinition?.(
			built.value.role,
			built.value.permissions,
			built.value.organizations,
		);
		await d.roleRepository.save(built.value.role);
		return succeed({
			id: built.value.role.id,
			tenantId: input.actor.tenantId,
			name: built.value.role.name,
			kind: "custom",
			permissions: input.permissions.map((p) => ({ ...p })),
			organizationIds: [...input.organizationIds],
		});
	};
