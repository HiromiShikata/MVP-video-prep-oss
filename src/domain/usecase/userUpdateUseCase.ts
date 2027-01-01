import type { PermissionActor } from "../entity/permissionDecision";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import { type DomainResult, fail, succeed } from "../result";
import { requirePermission } from "./permissionRequire";
import { assignTenantUserOrganization } from "../entity/tenantUserOrganization";
import { assignTenantUserRole } from "../entity/tenantUserRole";
import { suspendTenantUser } from "../entity/tenantUser";
import { roleWithin, userViewOf } from "./managementHelpers";
export const UserUpdateUseCase =
	(d: {
		tenantUserRepository: TenantUserRepository;
		userRepository: UserRepository;
		roleRepository: RoleRepository;
		organizationRepository: OrganizationRepository;
		tenantUserRoleRepository: TenantUserRoleRepository;
		tenantUserOrganizationRepository: TenantUserOrganizationRepository;
		idGenerator: IdGenerator;
		sessionRepository?: Pick<SessionRepository, "deleteByUserExcept">;
	}) =>
	async (input: {
		actor: PermissionActor;
		tenantUserId: string;
		organizationIds?: readonly string[];
		roleIds?: readonly string[];
		status?: "active" | "suspended";
	}): Promise<
		DomainResult<Awaited<ReturnType<typeof userViewOf>>, { reason: string }>
	> => {
		const target = await d.tenantUserRepository.findById(
			input.actor.tenantId,
			input.tenantUserId,
		);
		if (!target) return fail({ reason: "tenant_user_not_found" });
		const currentOrgs = (
			(await d.tenantUserOrganizationRepository.findByTenantUser?.(
				input.actor.tenantId,
				target.id,
			)) ?? []
		).map((row) => row.organizationId);
		const requestedOrgs =
			input.organizationIds === undefined
				? currentOrgs
				: [...input.organizationIds];
		const p =
			input.status !== undefined && input.status !== target.status
				? requirePermission(input.actor, {
						permissionCode: "user_invitation",
						operation: "suspend",
						organizationIds: currentOrgs,
					})
				: input.organizationIds !== undefined || input.roleIds !== undefined
					? requirePermission(input.actor, {
							permissionCode: "user_invitation",
							operation: "invite",
							organizationIds: [...new Set([...currentOrgs, ...requestedOrgs])],
						})
					: { ok: true as const, value: null };
		if (!p.ok) return fail({ reason: p.error });
		if (input.status === "suspended" && target.status === "suspended")
			return fail({ reason: "already_suspended" });
		if (input.status === "active" && target.status === "active")
			return fail({ reason: "already_active" });
		for (const id of requestedOrgs) {
			const org = await d.organizationRepository.findById(
				input.actor.tenantId,
				id,
			);
			if (!org) return fail({ reason: "organization_not_found" });
			if (org.status === "suspended")
				return fail({ reason: "organization_suspended" });
		}
		const existingRoleRows =
			(await d.tenantUserRoleRepository.findByTenantUser?.(
				input.actor.tenantId,
				target.id,
			)) ?? [];
		const requestedRoles =
			input.roleIds === undefined
				? existingRoleRows.map((row) => row.roleId)
				: [...input.roleIds];
		const roleRows = [];
		for (const id of requestedRoles) {
			const role = await d.roleRepository.findById(id);
			if (input.roleIds === undefined) {
				continue;
			}
			if (!role || role.tenantId !== input.actor.tenantId)
				return fail({ reason: "role_not_found" });
			const assigned = assignTenantUserRole(
				d.idGenerator.generate(),
				target,
				role,
			);
			if (!assigned.ok) return fail(assigned.error);
			if (!(await roleWithin(input.actor, role, d.roleRepository)))
				return fail({ reason: "wider_than_own_permission" });
			roleRows.push(assigned.value);
		}
		const ownerRole = (
			(await d.roleRepository.findByTenant?.(input.actor.tenantId)) ?? []
		).find((role) => role.kind === "owner");
		const currentRoles =
			(await d.tenantUserRoleRepository.findByTenant?.(input.actor.tenantId)) ??
			[];
		if (
			ownerRole &&
			currentRoles.some(
				(row) => row.tenantUserId === target.id && row.roleId === ownerRole.id,
			) &&
			(input.status === "suspended" ||
				!requestedRoles.includes(ownerRole.id)) &&
			(
				(await d.tenantUserRepository.findAllByTenant?.(
					input.actor.tenantId,
				)) ?? []
			)
				.filter((row) => row.status === "active")
				.filter((row) =>
					currentRoles.some(
						(roleRow) =>
							roleRow.tenantUserId === row.id &&
							roleRow.roleId === ownerRole.id,
					),
				).length +
				((
					(await d.tenantUserRepository.findAllByTenant?.(
						input.actor.tenantId,
					)) ?? []
				).some((row) => row.id.startsWith("owner-") && row.id !== target.id)
					? 1
					: 0) <=
				1
		)
			return fail({ reason: "last_owner" });
		if (input.status === "suspended" && target.id === input.actor.tenantUserId)
			return fail({ reason: "self_suspension" });
		const updated =
			input.status === "suspended"
				? (() => {
						const suspended = suspendTenantUser(target);
						return suspended.ok ? suspended.value : null;
					})()
				: input.status === "active"
					? { ...target, status: "active" as const }
					: target;
		if (!updated) return fail({ reason: "already_suspended" });
		await d.tenantUserRepository.save(updated);
		if (input.status === "suspended")
			await d.sessionRepository?.deleteByUserExcept?.(target.userId, null);
		const orgRows = requestedOrgs
			.map((id) =>
				assignTenantUserOrganization(d.idGenerator.generate(), updated, {
					id,
					tenantId: input.actor.tenantId,
					name: "",
					status: "active" as const,
				}),
			)
			.map((result) => (result.ok ? result.value : null))
			.filter(
				(
					result,
				): result is import("../entity/tenantUserOrganization").TenantUserOrganization =>
					result !== null,
			);
		await d.tenantUserOrganizationRepository.replaceForTenantUser?.(
			input.actor.tenantId,
			target.id,
			orgRows,
		);
		if (input.roleIds !== undefined)
			await d.tenantUserRoleRepository.replaceForTenantUser?.(
				input.actor.tenantId,
				target.id,
				roleRows,
			);
		return succeed(
			await userViewOf(
				updated,
				d.userRepository,
				d.tenantUserRoleRepository,
				d.tenantUserOrganizationRepository,
			),
		);
	};
