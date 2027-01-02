import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { PermissionActor } from "../entity/permissionDecision";
import type { Role } from "../entity/role";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import type { RoleRepository } from "./adapter-interface/repository/RoleRepository";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import { RoleCreateUseCase } from "./roleCreateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "role_permission",
			operations: ["create"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["view"],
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

	rows: Role[] = [];
	async findById(id: string) {
		return this.rows.find((role) => role.id === id) ?? null;
	}
	async save(role: Role) {
		this.rows.push(role);
	}
	async delete() {}
	async findByTenant(tenantId: string) {
		return this.rows.filter((role) => role.tenantId === tenantId);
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
const permission = {
	permissionCode: "user_invitation" as const,
	operations: ["view"] as const,
	visibleScope: "tenant" as const,
};

describe("RoleCreateUseCase", () => {
	it.each([
		{
			name: "",
			permissions: [permission],
			organizationIds: [],
			reason: "name_empty",
		},
		{
			name: "n".repeat(101),
			permissions: [permission],
			organizationIds: [],
			reason: "name_too_long",
		},
		{
			name: "Editor",
			permissions: [{ ...permission, operations: [] as never }],
			organizationIds: [],
			reason: "invalid_role_permission",
		},
		{
			name: "Editor",
			permissions: [permission, permission],
			organizationIds: [],
			reason: "invalid_role_permission",
		},
		{
			name: "Editor",
			permissions: [{ ...permission, visibleScope: "organization" as const }],
			organizationIds: [],
			reason: "organization_scope_empty",
		},
		{
			name: "Editor",
			permissions: [permission],
			organizationIds: ["missing"],
			reason: "organization_not_found",
		},
		{
			name: "Editor",
			permissions: [permission],
			organizationIds: ["org-s"],
			reason: "organization_not_found",
		},
	])(
		"returns $reason",
		async ({ name, permissions, organizationIds, reason }) => {
			const result = await RoleCreateUseCase({
				roleRepository: new Roles(),
				organizationRepository: new Organizations(),
				idGenerator: new Ids(),
			})({ actor, name, permissions, organizationIds });
			expect(result).toEqual({ ok: false, error: { reason } });
		},
	);
	it("creates a custom role and refuses an actor without create permission", async () => {
		const result = await RoleCreateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({
			actor,
			name: " Editor ",
			permissions: [permission],
			organizationIds: [],
		});
		expect(result.ok && result.value).toMatchObject({
			name: "Editor",
			kind: "custom",
			tenantId: "tenant-a",
		});
		const denied = await RoleCreateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({
			actor: { ...actor, grants: [] },
			name: "Editor",
			permissions: [permission],
			organizationIds: [],
		});
		expect(denied).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
	it("refuses a role permission wider than the actor's organization grant", async () => {
		const limitedActor: PermissionActor = {
			...actor,
			grants: [
				...actor.grants,
				{
					roleKind: "custom",
					permissionCode: "user_invitation",
					operations: ["view"],
					visibleScope: "organization",
					roleOrganizationIds: ["org-a"],
				},
			],
		};
		const result = await RoleCreateUseCase({
			roleRepository: new Roles(),
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({
			actor: limitedActor,
			name: "Editor",
			permissions: [{ ...permission, visibleScope: "tenant" }],
			organizationIds: [],
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "wider_than_own_permission" },
		});
	});
});
