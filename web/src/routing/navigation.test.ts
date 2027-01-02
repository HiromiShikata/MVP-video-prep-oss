import { describe, expect, it } from "vitest";
import type { PermissionCode } from "../../../src/domain/entity/permission";
import type { SessionState } from "../session/session";
import { buildNavigationItems } from "./navigation";

const tenant = { id: "t1", name: "Tenant" };

const memberSession = (codes: ReadonlyArray<PermissionCode>): SessionState => ({
	user: {
		id: "u1",
		name: "Member",
		email: "member@example.com",
		displayLanguage: "ja",
		accountKind: "member",
	},
	tenant,
	grantedPermissions: codes.map((permissionCode) => ({
		permissionCode,
		operations: ["view"],
	})),
});

describe("buildNavigationItems", () => {
	it.each<{
		name: string;
		session: SessionState;
		currentPath: string;
		expectedKeys: ReadonlyArray<string>;
	}>([
		{
			name: "a member without grants sees only the dashboard",
			session: memberSession([]),
			currentPath: "/tenants/t1",
			expectedKeys: ["dashboard"],
		},
		{
			name: "a member sees the sections whose view permission is granted",
			session: memberSession(["style_guide", "export"]),
			currentPath: "/tenants/t1",
			expectedKeys: ["dashboard", "style-guides", "exports"],
		},
		{
			name: "a member with only edit (no view) does not see the section",
			session: {
				...memberSession([]),
				grantedPermissions: [
					{ permissionCode: "role_permission", operations: ["edit"] },
				],
			},
			currentPath: "/tenants/t1",
			expectedKeys: ["dashboard"],
		},
		{
			name: "a SuperAdmin outside a tenant sees only the tenant list",
			session: {
				...memberSession([]),
				tenant: null,
				user: { ...memberSession([]).user, accountKind: "superAdmin" },
			},
			currentPath: "/tenants",
			expectedKeys: ["tenants"],
		},
		{
			name: "a SuperAdmin inside a tenant also sees the tenant list",
			session: {
				...memberSession(["tenant_setting"]),
				user: { ...memberSession([]).user, accountKind: "superAdmin" },
			},
			currentPath: "/tenants/t1/settings",
			expectedKeys: ["tenants", "dashboard", "settings"],
		},
	])("$name", ({ session, currentPath, expectedKeys }) => {
		expect(
			buildNavigationItems(session, currentPath).map((item) => item.key),
		).toEqual(expectedKeys);
	});

	it.each<{
		name: string;
		currentPath: string;
		current: ReadonlyArray<string>;
	}>([
		{
			name: "the dashboard is current on its own path",
			currentPath: "/tenants/t1",
			current: ["dashboard"],
		},
		{
			name: "a section is current on a path below it",
			currentPath: "/tenants/t1/style-guides/s1",
			current: ["style-guides"],
		},
		{
			name: "a prefix of another name is not a match",
			currentPath: "/tenants/t1/style-guidesX",
			current: [],
		},
	])("marks the current item: $name", ({ currentPath, current }) => {
		const items = buildNavigationItems(
			memberSession(["style_guide"]),
			currentPath,
		);
		expect(
			items.filter((item) => item.isCurrent).map((item) => item.key),
		).toEqual(current);
	});

	it.each<{ name: string; currentPath: string }>([
		{
			name: "the candidates of a source",
			currentPath: "/tenants/t1/source-media/m1/clip-candidates",
		},
		{
			name: "the subtitles of a clip",
			currentPath: "/tenants/t1/clip-candidates/c1/subtitles",
		},
		{
			name: "the checks of a clip",
			currentPath: "/tenants/t1/clip-candidates/c1/checks",
		},
	])("keeps 素材 selected on $name", ({ currentPath }) => {
		const items = buildNavigationItems(memberSession(["media"]), currentPath);
		expect(items.find((item) => item.key === "source-media")?.isCurrent).toBe(
			true,
		);
	});

	it("links each item under the tenant path", () => {
		const items = buildNavigationItems(memberSession(["media"]), "/tenants/t1");
		expect(items.map((item) => item.href)).toEqual([
			"/tenants/t1",
			"/tenants/t1/source-media",
		]);
	});

	it.each([
		"/tenants/t1/users/imports/new",
		"/tenants/t1/organizations",
		"/tenants/t1/organizations/imports/new",
		"/tenants/t1/invitations",
	])("selects the users and organizations parent below %s", (currentPath) => {
		const items = buildNavigationItems(
			memberSession(["user_invitation"]),
			currentPath,
		);
		expect(items.find((item) => item.key === "users")?.isCurrent).toBe(true);
	});

	it("shows the tenant sidebar on the profile screen", () => {
		const items = buildNavigationItems(
			memberSession(["user_invitation"]),
			"/profile",
			null,
		);
		expect(items.map((item) => item.key)).toContain("users");
	});

	it("selects the tenant parent when creating a tenant", () => {
		const session: SessionState = {
			...memberSession([]),
			tenant: null,
			user: { ...memberSession([]).user, accountKind: "superAdmin" },
		};
		const items = buildNavigationItems(session, "/tenants/new", null);
		expect(items.find((item) => item.key === "tenants")?.isCurrent).toBe(true);
	});
});
