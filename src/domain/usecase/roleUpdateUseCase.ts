import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { PermissionActor } from "../entity/permissionDecision";
import type { RoleInputPermission, RoleView } from "./roleCreateUseCase";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
import { RoleCreateUseCase } from "./roleCreateUseCase";
import { rolesWithinActor } from "./permissionWithinActor";
import { createRolePermission } from "../entity/rolePermission";
import { assignRoleOrganization } from "../entity/roleOrganization";
export const RoleUpdateUseCase =
	(d: {
		roleRepository: RoleRepository;
		organizationRepository: OrganizationRepository;
	}) =>
	async (input: {
		actor: PermissionActor;
		roleId: string;
		name?: string;
		permissions?: readonly RoleInputPermission[];
		organizationIds?: readonly string[];
	}): Promise<DomainResult<RoleView, { reason: string }>> => {
		const role = await d.roleRepository.findById(input.roleId);
		if (!role) return fail({ reason: "role_target_not_found" });
		if (role.kind !== "custom") return fail({ reason: "fixed_role" });
		if (role.tenantId !== input.actor.tenantId)
			return fail({ reason: "role_target_not_found" });
		const p = requirePermission(input.actor, {
			permissionCode: "role_permission",
			operation: "edit",
			organizationIds: [],
		});
		if (!p.ok) return fail({ reason: p.error });
		const name = input.name === undefined ? role.name : input.name.trim();
		const permissions =
			input.permissions ??
			((await d.roleRepository.findPermissions?.(role.id)) ?? []).map(
				({ permissionCode, operations, visibleScope }) => ({
					permissionCode,
					operations,
					visibleScope,
				}),
			);
		const organizationIds =
			input.organizationIds ??
			((await d.roleRepository.findRoleOrganizations?.(role.id)) ?? []).map(
				(row) => row.organizationId,
			);
		const creator = RoleCreateUseCase({
			roleRepository: d.roleRepository,
			organizationRepository: d.organizationRepository,
			idGenerator: { generate: () => `${role.id}-generated` },
		});
		const built = await creator({
			actor: {
				...input.actor,
				grants: [
					...input.actor.grants,
					{
						roleKind: "owner",
						permissionCode: "role_permission",
						operations: ["create"],
						visibleScope: "tenant",
						roleOrganizationIds: [],
					},
				],
			},
			name,
			permissions,
			organizationIds,
		});
		if (!built.ok) return built;
		const updated = { ...role, name };
		const rows = permissions
			.map((permission, index) =>
				createRolePermission(role, {
					id: `${role.id}-permission-${index}`,
					roleId: role.id,
					...permission,
				}),
			)
			.filter((result) => result.ok)
			.map((result) => result.value);
		const orgRows = (
			await Promise.all(
				organizationIds.map(async (id, index) => {
					const org = await d.organizationRepository.findById(
						input.actor.tenantId,
						id,
					);
					return org
						? assignRoleOrganization(
								`${role.id}-organization-${index}`,
								updated,
								org,
							)
						: null;
				}),
			)
		)
			.filter(
				(
					result,
				): result is {
					ok: true;
					value: import("../entity/roleOrganization").RoleOrganization;
				} => result?.ok === true,
			)
			.map((result) => result.value);
		if (
			!rolesWithinActor(
				input.actor,
				rows.map((row) => ({
					permissionCode: row.permissionCode,
					operations: row.operations,
					visibleScope: row.visibleScope,
					organizationIds,
				})),
			)
		)
			return fail({ reason: "wider_than_own_permission" });
		await d.roleRepository.saveDefinition?.(updated, rows, orgRows);
		await d.roleRepository.save(updated);
		return succeed({
			id: updated.id,
			tenantId: input.actor.tenantId,
			name: updated.name,
			kind: "custom",
			permissions: permissions.map((item) => ({ ...item })),
			organizationIds: [...organizationIds],
		});
	};
