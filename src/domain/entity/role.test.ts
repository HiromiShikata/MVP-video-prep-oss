import { describe, expect, it } from "vitest";
import { isRoleEditable, type Role } from "./role";
import { assignUserRole } from "./userRole";
import { assignTenantUserRole } from "./tenantUserRole";
import type { User } from "./user";
import type { TenantUser } from "./tenantUser";
import type { Organization } from "./organization";
import { assignRoleOrganization } from "./roleOrganization";
import { assignTenantUserOrganization } from "./tenantUserOrganization";

const superAdminRole: Role = {
	id: "role-super-admin",
	tenantId: null,
	name: "SuperAdmin",
	kind: "superAdmin",
};
const ownerRole: Role = {
	id: "role-owner-1",
	tenantId: "tenant-1",
	name: "Owner",
	kind: "owner",
};
const customRole: Role = {
	id: "role-custom-1",
	tenantId: "tenant-1",
	name: "Editor",
	kind: "custom",
};
const otherTenantCustomRole: Role = {
	id: "role-custom-2",
	tenantId: "tenant-2",
	name: "Editor",
	kind: "custom",
};

const tenantUser: TenantUser = {
	id: "tenant-user-1",
	tenantId: "tenant-1",
	userId: "user-1",
	status: "active",
};
const otherTenantUser: TenantUser = {
	id: "tenant-user-2",
	tenantId: "tenant-2",
	userId: "user-2",
	status: "active",
};
const organization: Organization = {
	id: "organization-1",
	tenantId: "tenant-1",
	name: "Team A",
	status: "active",
};
const otherOrganization: Organization = {
	id: "organization-2",
	tenantId: "tenant-2",
	name: "Team B",
	status: "active",
};
const memberUser: User = {
	id: "user-1",
	email: "user-1@example.com",
	name: "user-1",
	displayLanguage: "ja",
	passwordHash: null,
	accountKind: "member",
};
const superAdminUser: User = {
	...memberUser,
	id: "user-super",
	accountKind: "superAdmin",
};

describe("role and assignment invariants", () => {
	it("allows editing only custom roles", () => {
		const results = [superAdminRole, ownerRole, customRole].map((role) => ({
			id: role.id,
			editable: isRoleEditable(role),
		}));
		expect(results).toEqual([
			{ id: "role-super-admin", editable: false },
			{ id: "role-owner-1", editable: false },
			{ id: "role-custom-1", editable: true },
		]);
	});

	it("assigns a tenant role only inside its tenant and never a super admin role", () => {
		const cases = [
			{
				name: "custom role in the same tenant",
				tenantUser,
				role: customRole,
				reason: null,
			},
			{
				name: "owner role in the same tenant",
				tenantUser,
				role: ownerRole,
				reason: null,
			},
			{
				name: "role of another tenant",
				tenantUser,
				role: otherTenantCustomRole,
				reason: "tenant_mismatch",
			},
			{
				name: "tenant user of another tenant",
				tenantUser: otherTenantUser,
				role: customRole,
				reason: "tenant_mismatch",
			},
			{
				name: "super admin role",
				tenantUser,
				role: superAdminRole,
				reason: "super_admin_role_not_assignable_in_tenant",
			},
		];
		const results = cases.map((c) => {
			const result = assignTenantUserRole(
				"tenant-user-role-1",
				c.tenantUser,
				c.role,
			);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.reason })),
		);
	});

	it("assigns the super admin role only to a super admin user", () => {
		const cases = [
			{
				name: "super admin user with super admin role",
				user: superAdminUser,
				role: superAdminRole,
				reason: null,
			},
			{
				name: "member user with super admin role",
				user: memberUser,
				role: superAdminRole,
				reason: "not_super_admin_user",
			},
			{
				name: "super admin user with owner role",
				user: superAdminUser,
				role: ownerRole,
				reason: "not_super_admin_role",
			},
		];
		const results = cases.map((c) => {
			const result = assignUserRole("user-role-1", c.user, c.role);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.reason })),
		);
	});

	it("attaches a role to an organization scope only for custom roles in the same tenant", () => {
		const cases = [
			{
				name: "custom role and organization in the same tenant",
				role: customRole,
				organization,
				reason: null,
			},
			{
				name: "owner role has no organization scope",
				role: ownerRole,
				organization,
				reason: "fixed_role_has_no_organization_scope",
			},
			{
				name: "custom role and organization of another tenant",
				role: customRole,
				organization: otherOrganization,
				reason: "tenant_mismatch",
			},
		];
		const results = cases.map((c) => {
			const result = assignRoleOrganization(
				"role-organization-1",
				c.role,
				c.organization,
			);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.reason })),
		);
	});

	it("attaches a tenant user to an organization only inside the same tenant", () => {
		const cases = [
			{ name: "same tenant", tenantUser, organization, reason: null },
			{
				name: "organization of another tenant",
				tenantUser,
				organization: otherOrganization,
				reason: "tenant_mismatch",
			},
		];
		const results = cases.map((c) => {
			const result = assignTenantUserOrganization(
				"tenant-user-organization-1",
				c.tenantUser,
				c.organization,
			);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.reason })),
		);
	});
});
