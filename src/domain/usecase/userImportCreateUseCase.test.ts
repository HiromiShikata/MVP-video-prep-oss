import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import type { TenantUser } from "../entity/tenantUser";
import type { TenantUserOrganization } from "../entity/tenantUserOrganization";
import type { User } from "../entity/user";
import type { Role } from "../entity/role";
import type { RolePermission } from "../entity/rolePermission";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { TenantUserRepository } from "./adapter-interface/repository/TenantUserRepository";
import type { TenantUserOrganizationRepository } from "./adapter-interface/repository/TenantUserOrganizationRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { UserOrganizationImportRepository } from "./adapter-interface/repository/UserOrganizationImportRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { Clock } from "./adapter-interface/external/Clock";
import { UserImportCreateUseCase } from "./userImportCreateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["import"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["invite"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
class Ids implements IdGenerator {
	private n = 0;
	generate() {
		this.n += 1;
		return `id-${this.n}`;
	}
}
class Hash implements TokenHasher {
	async hash(value: string) {
		return `key-${value.length}`;
	}
}
class Time implements Clock {
	now() {
		return "2026-12-31T00:00:00.000Z";
	}
}
class Tokens implements TokenGenerator {
	private next = 1;
	generate() {
		return `invite-token-${this.next++}`;
	}
}
class Roles implements RoleRepository {
	readonly role: Role = {
		id: "role-member",
		tenantId: "tenant-a",
		name: "Member",
		kind: "custom",
	};
	readonly permissionRows: RolePermission[] = [];
	async findById(roleId: string) {
		return roleId === this.role.id ? this.role : null;
	}
	async save() {}
	async delete() {}
	async findPermissions(): Promise<readonly RolePermission[]> {
		return this.permissionRows;
	}
}
class Organizations implements OrganizationRepository {
	rows: Organization[] = [
		{ id: "org-a", tenantId: "tenant-a", name: "Org A", status: "active" },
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
	async save(row: Organization) {
		this.rows.push(row);
	}
}
class Users implements UserRepository {
	rows: User[] = [];
	async findById(id: string) {
		return this.rows.find((row) => row.id === id) ?? null;
	}
	async findByEmail(email: string) {
		return this.rows.find((row) => row.email === email) ?? null;
	}
	async save(row: User) {
		this.rows.push(row);
	}
}
class TenantUsers implements TenantUserRepository {
	rows: TenantUser[] = [];
	async findById(tenantId: string, id: string) {
		return (
			this.rows.find((row) => row.tenantId === tenantId && row.id === id) ??
			null
		);
	}
	async findByUser(tenantId: string, userId: string) {
		return (
			this.rows.find(
				(row) => row.tenantId === tenantId && row.userId === userId,
			) ?? null
		);
	}
	async findAllByUser(userId: string) {
		return this.rows.filter((row) => row.userId === userId);
	}
	async findAllByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async save(row: TenantUser) {
		this.rows.push(row);
	}
}
class TenantUserOrganizations implements TenantUserOrganizationRepository {
	rows: TenantUserOrganization[] = [];
	async save(row: TenantUserOrganization) {
		this.rows.push(row);
	}
	async findByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async findByTenantUser(tenantId: string, id: string) {
		return this.rows.filter(
			(row) => row.tenantId === tenantId && row.tenantUserId === id,
		);
	}
	async replaceForTenantUser() {}
}
class Imports implements UserOrganizationImportRepository {
	calls: Parameters<UserOrganizationImportRepository["registerBatch"]>[0][] =
		[];
	async registerBatch(
		input: Parameters<UserOrganizationImportRepository["registerBatch"]>[0],
	) {
		this.calls.push(input);
	}
}
const setup = () => {
	const organizations = new Organizations();
	const users = new Users();
	const tenantUsers = new TenantUsers();
	const tenantUserOrganizations = new TenantUserOrganizations();
	const imports = new Imports();
	const roles = new Roles();
	const create = UserImportCreateUseCase({
		tenantUserRepository: tenantUsers,
		userRepository: users,
		organizationRepository: organizations,
		tenantUserOrganizationRepository: tenantUserOrganizations,
		userOrganizationImportRepository: imports,
		roleRepository: roles,
		tokenGenerator: new Tokens(),
		idGenerator: new Ids(),
		tokenHasher: new Hash(),
		clock: new Time(),
	});
	return { create, imports, users, tenantUsers, roles };
};

describe("UserImportCreateUseCase", () => {
	it("returns csv_invalid with line numbers and reasons without registering a faulty file", async () => {
		const { create, imports } = setup();
		const result = await create({
			actor,
			kind: "users",
			roleId: "role-member",
			csvText: "email,name,organizationName\ninvalid,User,Org A\n",
		});
		expect(result).toEqual({
			ok: false,
			error: {
				reason: "csv_invalid",
				rowErrors: [{ rowNumber: 2, reason: "email_invalid" }],
			},
		});
		expect(imports.calls).toHaveLength(0);
	});
	it("registers every valid organization row in exactly one batch", async () => {
		const { create, imports } = setup();
		const csvText = "name\nOrg B\nOrg C\n";
		const result = await create({
			actor,
			kind: "organizations",
			csvText,
			roleId: null,
		});
		expect(
			result.ok &&
				"registeredCount" in result.value &&
				result.value.registeredCount,
		).toBe(2);
		expect(imports.calls).toHaveLength(1);
		expect(
			imports.calls[0]?.organizations.map((organization) => organization.name),
		).toEqual(["Org B", "Org C"]);
	});
	it("checks a valid file in dry-run mode and registers nothing", async () => {
		const { create, imports } = setup();
		const result = await create({
			actor,
			kind: "organizations",
			csvText: "name\nOrg B\nOrg C\n",
			roleId: null,
			dryRun: true,
		});
		expect(result).toEqual({
			ok: true,
			value: { rowCount: 2 },
		});
		expect(imports.calls).toHaveLength(0);
	});
	it("validates a dry run without registering or issuing invitations", async () => {
		const setupValue = setup();
		const result = await setupValue.create({
			actor,
			kind: "users",
			roleId: "role-member",
			csvText: "email,name,organizationName\nnew@example.com,New,Org A\n",
			dryRun: true,
		});
		expect(result).toEqual({ ok: true, value: { rowCount: 1 } });
		expect(setupValue.imports.calls).toHaveLength(0);
	});
	it("reports rowCount for a registered import", async () => {
		const setupValue = setup();
		const result = await setupValue.create({
			actor,
			kind: "organizations",
			roleId: null,
			csvText: "name\nOrg B\nOrg C\n",
			dryRun: false,
		});
		expect(result.ok && result.value.rowCount).toBe(2);
		expect(setupValue.imports.calls).toHaveLength(1);
	});
	it("reports an already-member row as csv_invalid", async () => {
		const setupValue = setup();
		await setupValue.users.save({
			id: "existing-user",
			email: "existing@example.com",
			name: "Existing",
			displayLanguage: "en",
			passwordHash: null,
			accountKind: "member",
		});
		await setupValue.tenantUsers.save({
			id: "existing-membership",
			tenantId: "tenant-a",
			userId: "existing-user",
			status: "active",
		});
		const result = await setupValue.create({
			actor,
			kind: "users",
			roleId: "role-member",
			csvText: "email,name,organizationName\nexisting@example.com,User,Org A\n",
		});
		expect(result).toEqual({
			ok: false,
			error: {
				reason: "csv_invalid",
				rowErrors: [{ rowNumber: 2, reason: "already_member" }],
			},
		});
		expect(setupValue.imports.calls).toHaveLength(0);
	});

	it("registers users and invitations in one batch without memberships", async () => {
		const setupValue = setup();
		const result = await setupValue.create({
			actor,
			kind: "users",
			roleId: "role-member",
			csvText: "email,name,organizationName\nnew@example.com,New,Org A\n",
		});
		expect(result.ok).toBe(true);
		expect(setupValue.imports.calls).toHaveLength(1);
		expect(setupValue.imports.calls[0]).toMatchObject({
			kind: "users",
			users: [
				{
					email: "new@example.com",
					name: "New",
					displayLanguage: "ja",
					passwordHash: null,
				},
			],
			invitations: [
				{
					invitation: { email: "new@example.com" },
					assignment: { roleId: "role-member", organizationIds: ["org-a"] },
				},
			],
		});
		expect(setupValue.imports.calls[0]).not.toHaveProperty("tenantUsers");
		expect(setupValue.imports.calls[0]).not.toHaveProperty(
			"tenantUserOrganizations",
		);
	});

	it.each([
		{ name: "a missing role", roleId: null, reason: "role_required" },
		{
			name: "an unknown role",
			roleId: "role-unknown",
			reason: "role_not_found",
		},
	])("refuses $name", async ({ roleId, reason }) => {
		const { create, imports } = setup();
		const result = await create({
			actor,
			kind: "users",
			roleId,
			csvText: "email,name,organizationName\nnew@example.com,New,Org A\n",
		});
		expect(result).toEqual({ ok: false, error: { reason } });
		expect(imports.calls).toHaveLength(0);
	});

	it("refuses a role wider than the actor", async () => {
		const setupValue = setup();
		setupValue.roles.permissionRows.push({
			id: "permission-row",
			roleId: "role-member",
			permissionCode: "role_permission",
			operations: ["delete"],
			visibleScope: "tenant",
		});
		const result = await setupValue.create({
			actor,
			kind: "users",
			roleId: "role-member",
			csvText: "email,name,organizationName\nnew@example.com,New,Org A\n",
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "wider_than_own_permission" },
		});
		expect(setupValue.imports.calls).toHaveLength(0);
	});
});
