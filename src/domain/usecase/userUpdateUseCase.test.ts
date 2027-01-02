import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import type { Role } from "../entity/role";
import type { TenantUser } from "../entity/tenantUser";
import type { User } from "../entity/user";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { TenantUserRoleRepository } from "./adapter-interface/repository/TenantUserRoleRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import { UserUpdateUseCase } from "./userUpdateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["suspend", "invite"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const ownerRole: Role = {
	id: "owner-role",
	tenantId: "tenant-a",
	name: "Owner",
	kind: "owner",
};
const foreignOwnerRole: Role = {
	id: "owner-role-b",
	tenantId: "tenant-b",
	name: "Owner",
	kind: "owner",
};
const target: TenantUser = {
	id: "member-a",
	tenantId: "tenant-a",
	userId: "user-a",
	status: "active",
};
class Ids implements IdGenerator {
	private n = 0;
	generate() {
		this.n += 1;
		return `id-${this.n}`;
	}
}
class TenantUsers implements TenantUserRepository {
	rows = [
		target,
		{
			id: "owner-a",
			tenantId: "tenant-a",
			userId: "user-owner",
			status: "active" as const,
		},
	];
	async findById(tenantId: string, id: string) {
		return (
			this.rows.find((row) => row.tenantId === tenantId && row.id === id) ??
			null
		);
	}
	async findByUser() {
		return null;
	}
	async findAllByUser() {
		return [];
	}
	async findAllByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async save(row: TenantUser) {
		this.rows = this.rows.map((item) => (item.id === row.id ? row : item));
	}
}
class Users implements UserRepository {
	async findById(id: string) {
		return id === "user-a" || id === "user-owner"
			? ({
					id,
					email: `${id}@example.com`,
					name: "User A",
					displayLanguage: "en" as const,
					passwordHash: null,
					accountKind: "member" as const,
				} satisfies User)
			: null;
	}
	async findByEmail() {
		return null;
	}
	async save() {}
}
class Organizations implements OrganizationRepository {
	async findActiveMemberCountsByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	rows: Organization[] = [
		{ id: "org-a", tenantId: "tenant-a", name: "Org A", status: "active" },
		{ id: "org-s", tenantId: "tenant-a", name: "Org S", status: "suspended" },
	];
	async findById(tenantId: string, id: string) {
		return (
			this.rows.find((row) => row.tenantId === tenantId && row.id === id) ??
			null
		);
	}
	async findByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async save() {}
}
class Roles implements RoleRepository {
	async findActiveMemberCountsByTenant(
		_tenantId: string,
	): Promise<ReadonlyMap<string, number>> {
		return new Map();
	}
	async findById(id: string) {
		return id === ownerRole.id
			? ownerRole
			: id === foreignOwnerRole.id
				? foreignOwnerRole
				: null;
	}
	async save() {}
	async delete() {}
	async findByTenant() {
		return [ownerRole];
	}
	async findPermissions() {
		return [];
	}
	async findRoleOrganizations() {
		return [];
	}
	async countAssignments() {
		return 0;
	}
	async saveDefinition() {}
}
class RoleRows implements TenantUserRoleRepository {
	savedRows: readonly object[] = [];
	async save() {}
	async findByTenant() {
		return [
			{
				id: "tur",
				tenantId: "tenant-a",
				tenantUserId: "owner-a",
				roleId: "owner-role",
			},
		];
	}
	async findByTenantUser(_tenantId: string, tenantUserId: string) {
		return [
			{
				id: "tur",
				tenantId: "tenant-a",
				tenantUserId,
				roleId: "owner-role",
			},
		];
	}
	async replaceForTenantUser(
		_tenantId: string,
		_tenantUserId: string,
		rows: readonly object[],
	) {
		this.savedRows = rows;
	}
}
class OrganizationRows implements TenantUserOrganizationRepository {
	async findByTenantUserIds(): Promise<never> {
		throw new Error("not used by this test");
	}
	async save() {}
	async findByTenant() {
		return [
			{
				id: "tuo",
				tenantId: "tenant-a",
				tenantUserId: "member-a",
				organizationId: "org-a",
			},
		];
	}
	async findByTenantUser() {
		return [
			{
				id: "tuo",
				tenantId: "tenant-a",
				tenantUserId: "member-a",
				organizationId: "org-a",
			},
		];
	}
	async replaceForTenantUser() {}
}
const dependencies = () => ({
	tenantUserRepository: new TenantUsers(),
	userRepository: new Users(),
	roleRepository: new Roles(),
	organizationRepository: new Organizations(),
	tenantUserRoleRepository: new RoleRows(),
	tenantUserOrganizationRepository: new OrganizationRows(),
	idGenerator: new Ids(),
});

class RecordingSessions {
	revokedUserIds: string[] = [];
	async deleteByUserExcept(userId: string): Promise<void> {
		this.revokedUserIds.push(userId);
	}
}

describe("UserUpdateUseCase", () => {
	it.each([
		{
			tenantUserId: "missing",
			input: { status: "suspended" as const },
			reason: "tenant_user_not_found",
		},
		{
			tenantUserId: "member-a",
			input: { organizationIds: ["missing"] },
			reason: "organization_not_found",
		},
		{
			tenantUserId: "member-a",
			input: { organizationIds: ["org-s"] },
			reason: "organization_suspended",
		},
		{
			tenantUserId: "member-a",
			input: { roleIds: ["missing"] },
			reason: "role_not_found",
		},
	])("returns $reason", async ({ tenantUserId, input, reason }) => {
		const result = await UserUpdateUseCase(dependencies())({
			actor,
			tenantUserId,
			...input,
		});
		expect(result).toEqual({ ok: false, error: { reason } });
	});
	it("refuses assigning another tenant's Owner role", async () => {
		const testDependencies = dependencies();
		const result = await UserUpdateUseCase(testDependencies)({
			actor,
			tenantUserId: "member-a",
			roleIds: [foreignOwnerRole.id],
		});

		expect(result).toEqual({ ok: false, error: { reason: "role_not_found" } });
		expect(testDependencies.tenantUserRoleRepository.savedRows).toEqual([]);
	});
	it("allows one of two active owners to be suspended and rejects repeated status transitions", async () => {
		const twoOwners = dependencies();
		twoOwners.tenantUserRepository.rows.push({
			id: "owner-b",
			tenantId: "tenant-a",
			userId: "user-b",
			status: "active",
		});
		const allowedWithTwoOwners = await UserUpdateUseCase(twoOwners)({
			actor,
			tenantUserId: "owner-b",
			status: "suspended",
		});
		expect(allowedWithTwoOwners.ok).toBe(true);
		const repeated = await UserUpdateUseCase(dependencies())({
			actor,
			tenantUserId: "member-a",
			status: "active",
		});
		expect(repeated).toEqual({
			ok: false,
			error: { reason: "already_active" },
		});
	});
	it("ends the sessions of the suspended member's user at the time of suspension", async () => {
		const sessions = new RecordingSessions();
		const result = await UserUpdateUseCase({
			...dependencies(),
			sessionRepository: sessions,
		})({
			actor,
			tenantUserId: "member-a",
			status: "suspended",
		});
		expect(result.ok).toBe(true);
		expect(sessions.revokedUserIds).toEqual(["user-a"]);
	});
	it("refuses suspending the signed-in member's own membership", async () => {
		const testDependencies = dependencies();
		testDependencies.tenantUserRepository.rows.push({
			id: "owner-b",
			tenantId: "tenant-a",
			userId: "user-b",
			status: "active",
		});
		const result = await UserUpdateUseCase(testDependencies)({
			actor,
			tenantUserId: "owner-a",
			status: "suspended",
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "self_suspension" },
		});
	});
	it("refuses suspending the last active Owner", async () => {
		const result = await UserUpdateUseCase(dependencies())({
			actor: { ...actor, tenantUserId: "someone-else" },
			tenantUserId: "owner-a",
			status: "suspended",
		});
		expect(result).toEqual({ ok: false, error: { reason: "last_owner" } });
	});
});
