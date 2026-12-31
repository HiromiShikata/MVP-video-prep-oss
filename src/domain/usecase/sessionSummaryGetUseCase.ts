import {
	permissionCodes,
	permissionDefinitions,
	type PermissionOperation,
} from "../entity/permission";
import type { PermissionGrant } from "../entity/permissionDecision";
import type { Tenant } from "../entity/tenant";
import type { User } from "../entity/user";
import type { PermissionGrantRepository } from "./adapter-interface/repository/PermissionGrantRepository";
import type { TenantRepository } from "./adapter-interface/repository/TenantRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import { succeed } from "../result";

export type SessionSummaryGetUseCaseDependencies = {
	tenantUserRepository: TenantUserRepository;
	tenantRepository: TenantRepository;
	permissionGrantRepository: PermissionGrantRepository;
};

export type SessionSummary = {
	user: User;
	tenant: Pick<Tenant, "id" | "name"> | null;
	grantedPermissions: {
		permissionCode: (typeof permissionCodes)[number];
		operations: readonly PermissionOperation[];
	}[];
};

type SessionSummaryResult = { ok: true; value: SessionSummary };

const allPermissions = () =>
	permissionCodes.map((permissionCode) => ({
		permissionCode,
		operations: permissionDefinitions[permissionCode].operations,
	}));

const mergeGrants = (
	grants: readonly PermissionGrant[],
): SessionSummary["grantedPermissions"] => {
	const operationsByPermission = new Map<
		PermissionGrant["permissionCode"],
		Set<PermissionOperation>
	>();
	for (const grant of grants) {
		const operations =
			operationsByPermission.get(grant.permissionCode) ??
			new Set<PermissionOperation>();
		for (const operation of grant.operations) operations.add(operation);
		operationsByPermission.set(grant.permissionCode, operations);
	}
	return permissionCodes
		.filter((permissionCode) => operationsByPermission.has(permissionCode))
		.map((permissionCode) => ({
			permissionCode,
			operations: [...(operationsByPermission.get(permissionCode) ?? [])],
		}));
};

export const SessionSummaryGetUseCase =
	(dependencies: SessionSummaryGetUseCaseDependencies) =>
	async ({ user }: { user: User }): Promise<SessionSummaryResult> => {
		if (user.accountKind === "superAdmin") {
			return succeed({
				user,
				tenant: null,
				grantedPermissions: allPermissions(),
			});
		}
		const memberships = await dependencies.tenantUserRepository.findAllByUser(
			user.id,
		);
		const membership = memberships.find(({ status }) => status === "active");
		if (membership === undefined) {
			return succeed({ user, tenant: null, grantedPermissions: [] });
		}
		const tenant = await dependencies.tenantRepository.findById(
			membership.tenantId,
		);
		if (tenant === null) {
			return succeed({ user, tenant: null, grantedPermissions: [] });
		}
		const grants =
			await dependencies.permissionGrantRepository.findByTenantUser(
				tenant.id,
				membership.id,
			);
		const hasOwnerGrant = grants.some(({ roleKind }) => roleKind === "owner");
		return succeed({
			user,
			tenant: { id: tenant.id, name: tenant.name },
			grantedPermissions: hasOwnerGrant
				? allPermissions()
				: mergeGrants(grants),
		});
	};
