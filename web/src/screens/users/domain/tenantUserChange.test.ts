import { describe, expect, it } from "vitest";
import type { SessionState } from "../../../session/session";
import type { TenantUserApiItem } from "./tenantUserListItem";
import {
	canChangeTenantUser,
	tenantUserChangeBodyOf,
	tenantUserChangeDraftOf,
	tenantUserChangeErrorMessageOf,
	toggleTenantUserOrganizationId,
	toggleTenantUserRoleId,
	type TenantUserChangeDraft,
} from "./tenantUserChange";

const sessionWith = (
	grantedPermissions: SessionState["grantedPermissions"],
	accountKind: SessionState["user"]["accountKind"] = "member",
): SessionState => ({
	user: {
		id: "u1",
		name: "Example Member",
		email: "member@example.com",
		displayLanguage: "ja",
		accountKind,
	},
	tenant: { id: "t1", name: "Example Tenant" },
	grantedPermissions,
});

const apiUser: TenantUserApiItem = {
	id: "tu1",
	email: "target@example.com",
	name: "Target Member",
	status: "active",
	organizationIds: ["o1"],
	roleIds: ["r1", "r2"],
};

describe("tenantUserChangeDraftOf", () => {
	it.each<{
		name: string;
		user: TenantUserApiItem;
		expected: TenantUserChangeDraft;
	}>([
		{
			name: "starts from the organizations and roles the user already has",
			user: apiUser,
			expected: { organizationIds: ["o1"], roleIds: ["r1", "r2"] },
		},
		{
			name: "a user with no organization and no role starts empty",
			user: { ...apiUser, organizationIds: [], roleIds: [] },
			expected: { organizationIds: [], roleIds: [] },
		},
	])("$name", ({ user, expected }) => {
		expect(tenantUserChangeDraftOf(user)).toEqual(expected);
	});
});

describe("toggleTenantUserOrganizationId", () => {
	it.each<{
		name: string;
		selected: ReadonlyArray<string>;
		organizationId: string;
		expected: ReadonlyArray<string>;
	}>([
		{
			name: "choosing an organization adds it",
			selected: ["o1"],
			organizationId: "o2",
			expected: ["o1", "o2"],
		},
		{
			name: "choosing a chosen organization removes it",
			selected: ["o1", "o2"],
			organizationId: "o1",
			expected: ["o2"],
		},
	])("$name", ({ selected, organizationId, expected }) => {
		expect(toggleTenantUserOrganizationId(selected, organizationId)).toEqual(
			expected,
		);
	});
});

describe("toggleTenantUserRoleId", () => {
	it.each<{
		name: string;
		selected: ReadonlyArray<string>;
		roleId: string;
		expected: ReadonlyArray<string>;
	}>([
		{
			name: "choosing a role adds it",
			selected: [],
			roleId: "r1",
			expected: ["r1"],
		},
		{
			name: "choosing a chosen role removes it and keeps the others",
			selected: ["r1", "r2"],
			roleId: "r1",
			expected: ["r2"],
		},
	])("$name", ({ selected, roleId, expected }) => {
		expect(toggleTenantUserRoleId(selected, roleId)).toEqual(expected);
	});
});

describe("tenantUserChangeBodyOf", () => {
	it.each<{
		name: string;
		draft: TenantUserChangeDraft;
		expected: {
			organizationIds: ReadonlyArray<string>;
			roleIds: ReadonlyArray<string>;
		};
	}>([
		{
			name: "sends the chosen organizations and roles for the PATCH",
			draft: { organizationIds: ["o1", "o2"], roleIds: ["r2"] },
			expected: { organizationIds: ["o1", "o2"], roleIds: ["r2"] },
		},
		{
			name: "sends empty lists when the user is left with none",
			draft: { organizationIds: [], roleIds: [] },
			expected: { organizationIds: [], roleIds: [] },
		},
	])("$name", ({ draft, expected }) => {
		expect(tenantUserChangeBodyOf(draft)).toEqual(expected);
	});
});

describe("canChangeTenantUser", () => {
	it.each<{ name: string; session: SessionState; expected: boolean }>([
		{
			name: "a member with the invite operation of the user and organization permission may change users",
			session: sessionWith([
				{ permissionCode: "user_invitation", operations: ["view", "invite"] },
			]),
			expected: true,
		},
		{
			name: "a SuperAdmin may change users",
			session: sessionWith([], "superAdmin"),
			expected: true,
		},
		{
			name: "a member who may only import or view may not change users",
			session: sessionWith([
				{ permissionCode: "user_invitation", operations: ["view", "import"] },
			]),
			expected: false,
		},
	])("$name", ({ session, expected }) => {
		expect(canChangeTenantUser(session)).toBe(expected);
	});
});

describe("tenantUserChangeErrorMessageOf", () => {
	it.each<{ name: string; reason: string; expected: string }>([
		{
			name: "a role wider than the actor's own permission is refused by name",
			reason: "wider_than_own_permission",
			expected: "自分が持たないロールは付けられません。",
		},
		{
			name: "a suspended organization cannot be chosen",
			reason: "organization_suspended",
			expected: "停止中の組織は選べません。",
		},
		{
			name: "a role that no longer exists is named",
			reason: "role_not_found",
			expected: "選んだロールが見つかりません。",
		},
		{
			name: "the last owner cannot lose the owner role or organizations",
			reason: "last_owner",
			expected: "最後のオーナーの組織とロールは変えられません。",
		},
		{
			name: "any other failure shows the general message",
			reason: "tenant_user_not_found",
			expected: "変更できませんでした。時間をおいて再度お試しください。",
		},
	])("$name", ({ reason, expected }) => {
		expect(tenantUserChangeErrorMessageOf(reason)).toBe(expected);
	});
});
