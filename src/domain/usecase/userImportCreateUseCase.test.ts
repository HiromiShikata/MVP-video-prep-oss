import { describe, expect, it } from "vitest";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Organization } from "../entity/organization";
import type { TenantUser } from "../entity/tenantUser";
import type { TenantUserOrganization } from "../entity/tenantUserOrganization";
import type { User } from "../entity/user";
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
	const create = UserImportCreateUseCase({
		tenantUserRepository: tenantUsers,
		userRepository: users,
		organizationRepository: organizations,
		tenantUserOrganizationRepository: tenantUserOrganizations,
		userOrganizationImportRepository: imports,
		idGenerator: new Ids(),
		tokenHasher: new Hash(),
		clock: new Time(),
	});
	return { create, imports, users, tenantUsers };
};

describe("UserImportCreateUseCase", () => {
	it("returns csv_invalid with line numbers and reasons without registering a faulty file", async () => {
		const { create, imports } = setup();
		const result = await create({
			actor,
			kind: "users",
			csvText:
				"email,name,displayLanguage,organizationName\ninvalid,User,en,Org A\n",
		});
		expect(result).toEqual({
			ok: false,
			error: {
				reason: "csv_invalid",
				rowErrors: [{ lineNumber: 2, reason: "email_invalid" }],
			},
		});
		expect(imports.calls).toHaveLength(0);
	});
	it("registers every valid organization row in exactly one batch", async () => {
		const { create, imports } = setup();
		const csvText = "name\nOrg B\nOrg C\n";
		const result = await create({ actor, kind: "organizations", csvText });
		expect(result.ok && result.value.registeredCount).toBe(2);
		expect(imports.calls).toHaveLength(1);
		expect(
			imports.calls[0]?.organizations.map((organization) => organization.name),
		).toEqual(["Org B", "Org C"]);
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
			csvText:
				"email,name,displayLanguage,organizationName\nexisting@example.com,User,en,Org A\n",
		});
		expect(result).toEqual({
			ok: false,
			error: {
				reason: "csv_invalid",
				rowErrors: [{ lineNumber: 2, reason: "already_member" }],
			},
		});
		expect(setupValue.imports.calls).toHaveLength(0);
	});
});
