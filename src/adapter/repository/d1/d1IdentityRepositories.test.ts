import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Invitation } from "../../../domain/entity/invitation";
import type { Organization } from "../../../domain/entity/organization";
import type { Role } from "../../../domain/entity/role";
import type { Tenant } from "../../../domain/entity/tenant";
import type { TenantUser } from "../../../domain/entity/tenantUser";
import type { User } from "../../../domain/entity/user";
import { D1InvitationRepository } from "./D1InvitationRepository";
import { D1OrganizationRepository } from "./D1OrganizationRepository";
import { D1PermissionGrantRepository } from "./D1PermissionGrantRepository";
import { D1RoleRepository } from "./D1RoleRepository";
import { D1SessionRepository } from "./D1SessionRepository";
import { D1TenantRepository } from "./D1TenantRepository";
import { D1TenantUserRepository } from "./D1TenantUserRepository";
import { D1UserRepository } from "./D1UserRepository";
import {
	createTestD1Database,
	type TestD1Database,
} from "./createTestD1Database";
import { permissionCodes } from "../../../domain/entity/permission";

let testDatabase: TestD1Database;

beforeAll(async () => {
	testDatabase = await createTestD1Database();
});

afterAll(async () => {
	await testDatabase.dispose();
});

const tenantA: Tenant = {
	id: "t-a",
	name: "Tenant A",
	status: "active",
	sourceMediaRetentionDays: 30,
	createdAt: "2026-12-01T00:00:00.000Z",
};
const tenantB: Tenant = {
	id: "t-b",
	name: "Tenant B",
	status: "active",
	sourceMediaRetentionDays: 14,
	createdAt: "2026-12-01T00:00:00.000Z",
};
const user: User = {
	id: "u-1",
	email: "repo-user@example.com",
	name: "Repo User",
	displayLanguage: "en",
	passwordHash: "pbkdf2$stub",
	accountKind: "member",
};

describe("D1 identity repositories", () => {
	it("round-trips tenants and lists them", async () => {
		const repository = new D1TenantRepository(testDatabase.db);
		await repository.save(tenantA);
		await repository.save(tenantB);
		expect(await repository.findById("t-a")).toEqual(tenantA);
		expect(await repository.findById("missing")).toBeNull();
		expect((await repository.findAll()).map((tenant) => tenant.id)).toEqual([
			"t-a",
			"t-b",
		]);
	});

	it("round-trips users and finds them by email, with a null password hash allowed", async () => {
		const repository = new D1UserRepository(testDatabase.db);
		await repository.save(user);
		await repository.save({
			...user,
			id: "u-2",
			email: "no-password@example.com",
			passwordHash: null,
		});
		expect(await repository.findByEmail("repo-user@example.com")).toEqual(user);
		expect((await repository.findById("u-2"))?.passwordHash).toBeNull();
	});

	it("keeps organizations and memberships isolated by tenant", async () => {
		const organizations = new D1OrganizationRepository(testDatabase.db);
		const organization: Organization = {
			id: "org-a",
			tenantId: "t-a",
			name: "Team",
			status: "active",
		};
		await organizations.save(organization);
		expect(await organizations.findById("t-a", "org-a")).toEqual(organization);
		expect(await organizations.findById("t-b", "org-a")).toBeNull();
		expect(await organizations.findByTenant("t-b")).toEqual([]);

		const memberships = new D1TenantUserRepository(testDatabase.db);
		const membership: TenantUser = {
			id: "tu-1",
			tenantId: "t-a",
			userId: "u-1",
			status: "suspended",
		};
		await memberships.save(membership);
		expect(await memberships.findByUser("t-a", "u-1")).toEqual(membership);
		expect(await memberships.findByUser("t-b", "u-1")).toBeNull();
		expect(await memberships.findById("t-b", "tu-1")).toBeNull();
		expect(await memberships.findAllByUser("u-1")).toEqual([membership]);
	});

	it("stores invitations by token hash with their assignment, and persists the used and cancelled marks", async () => {
		const repository = new D1InvitationRepository(testDatabase.db);
		await new D1RoleRepository(testDatabase.db).save({
			id: "role-x",
			tenantId: "t-a",
			name: "Member",
			kind: "custom",
		});
		await new D1OrganizationRepository(testDatabase.db).save({
			id: "org-b",
			tenantId: "t-a",
			name: "Other team",
			status: "active",
		});
		const invitation: Invitation = {
			id: "inv-1",
			tenantId: "t-a",
			email: "invitee@example.com",
			tokenHash: "hash-1",
			expiresAt: "2027-01-07T00:00:00.000Z",
			cancelledAt: null,
			usedAt: null,
		};
		await repository.save({
			invitation,
			assignment: { roleId: "role-x", organizationIds: ["org-a", "org-b"] },
		});
		expect(await repository.findByTokenHash("hash-1")).toEqual({
			invitation,
			assignment: { roleId: "role-x", organizationIds: ["org-a", "org-b"] },
		});
		await repository.save({
			invitation: { ...invitation, usedAt: "2027-01-02T00:00:00.000Z" },
			assignment: { roleId: "role-x", organizationIds: ["org-a", "org-b"] },
		});
		expect(
			(await repository.findByTokenHash("hash-1"))?.invitation.usedAt,
		).toBe("2027-01-02T00:00:00.000Z");
		expect(await repository.findByTokenHash("unknown-hash")).toBeNull();
		expect(
			(await repository.findByTenant("t-a")).map(
				(record) => record.invitation.id,
			),
		).toEqual(["inv-1"]);
		expect(await repository.findByTenant("t-b")).toEqual([]);
	});

	it("round-trips sessions by token hash and deletes them", async () => {
		const repository = new D1SessionRepository(testDatabase.db);
		const session = {
			id: "s-1",
			userId: "u-1",
			tokenHash: "session-hash",
			expiresAt: "2027-01-30T00:00:00.000Z",
			createdAt: "2026-12-31T00:00:00.000Z",
		};
		await repository.save(session);
		expect(await repository.findByTokenHash("session-hash")).toEqual(session);
		await repository.delete("s-1");
		expect(await repository.findByTokenHash("session-hash")).toBeNull();
	});

	it("saves and deletes roles", async () => {
		const repository = new D1RoleRepository(testDatabase.db);
		const role: Role = {
			id: "role-1",
			tenantId: "t-a",
			name: "Editor",
			kind: "custom",
		};
		await repository.save(role);
		expect(await repository.findById("role-1")).toEqual(role);
		await repository.delete("role-1");
		expect(await repository.findById("role-1")).toBeNull();
	});

	it("counts only active members in a role's detail count and in the list count", async () => {
		const repository = new D1RoleRepository(testDatabase.db);
		const userRepository = new D1UserRepository(testDatabase.db);
		await repository.save({
			id: "role-count",
			tenantId: "t-a",
			name: "Counted",
			kind: "custom",
		});
		for (const [id, status] of [
			["count-active", "active"],
			["count-suspended", "suspended"],
		] as const) {
			await userRepository.save({
				...user,
				id: `user-${id}`,
				email: `${id}@example.com`,
			});
			await testDatabase.db
				.prepare(
					"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?)",
				)
				.bind(`tu-${id}`, "t-a", `user-${id}`, status)
				.run();
			await testDatabase.db
				.prepare(
					"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES (?, ?, ?, ?)",
				)
				.bind(`tur-${id}`, "t-a", `tu-${id}`, "role-count")
				.run();
		}
		expect(await repository.countAssignments("role-count")).toBe(1);
		expect(
			(await repository.findActiveMemberCountsByTenant("t-a")).get(
				"role-count",
			),
		).toBe(1);
	});
	it("derives grants from the role kind and from stored role permissions, scoped to the tenant", async () => {
		const db = testDatabase.db;
		await new D1TenantRepository(db).save({ ...tenantA, id: "t-grant" });
		await new D1UserRepository(db).save({
			...user,
			id: "u-grant",
			email: "grant@example.com",
		});
		await new D1UserRepository(db).save({
			...user,
			id: "u-grant-2",
			email: "grant-2@example.com",
		});
		await new D1TenantUserRepository(db).save({
			id: "tu-owner",
			tenantId: "t-grant",
			userId: "u-grant",
			status: "active",
		});
		await new D1TenantUserRepository(db).save({
			id: "tu-custom",
			tenantId: "t-grant",
			userId: "u-grant-2",
			status: "active",
		});
		await new D1RoleRepository(db).save({
			id: "role-owner-g",
			tenantId: "t-grant",
			name: "Owner",
			kind: "owner",
		});
		await new D1RoleRepository(db).save({
			id: "role-custom-g",
			tenantId: "t-grant",
			name: "Viewer",
			kind: "custom",
		});
		await new D1OrganizationRepository(db).save({
			id: "org-g",
			tenantId: "t-grant",
			name: "Team",
			status: "active",
		});
		await db.batch([
			db.prepare(
				"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES ('tur-1', 't-grant', 'tu-owner', 'role-owner-g')",
			),
			db.prepare(
				"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES ('tur-2', 't-grant', 'tu-custom', 'role-custom-g')",
			),
			db.prepare(
				"INSERT INTO role_permissions (id, role_id, permission_code, operations, visible_scope) VALUES ('rp-1', 'role-custom-g', 'style_guide', '[\"view\"]', 'organization')",
			),
			db.prepare(
				"INSERT INTO role_organizations (id, tenant_id, role_id, organization_id) VALUES ('ro-1', 't-grant', 'role-custom-g', 'org-g')",
			),
		]);
		const repository = new D1PermissionGrantRepository(db);
		const ownerGrants = await repository.findByTenantUser(
			"t-grant",
			"tu-owner",
		);
		expect(ownerGrants.map((grant) => grant.permissionCode).sort()).toEqual(
			[...permissionCodes].sort(),
		);
		expect(
			ownerGrants.every(
				(grant) =>
					grant.roleKind === "owner" && grant.visibleScope === "tenant",
			),
		).toBe(true);
		expect(await repository.findByTenantUser("t-grant", "tu-custom")).toEqual([
			{
				roleKind: "custom",
				permissionCode: "style_guide",
				operations: ["view"],
				visibleScope: "organization",
				roleOrganizationIds: ["org-g"],
			},
		]);
		expect(await repository.findByTenantUser("t-b", "tu-custom")).toEqual([]);
	});
});
