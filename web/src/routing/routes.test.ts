import { describe, expect, it } from "vitest";
import { parseRoute, routePaths } from "./routes";

describe("parseRoute", () => {
	it.each<{
		name: string;
		pathname: string;
		search: string;
		expected: ReturnType<typeof parseRoute>;
	}>([
		{ name: "root", pathname: "/", search: "", expected: { kind: "root" } },
		{
			name: "login",
			pathname: "/login",
			search: "",
			expected: { kind: "login" },
		},
		{
			name: "tenant list with a trailing slash",
			pathname: "/tenants/",
			search: "",
			expected: { kind: "tenants" },
		},
		{
			name: "tenant creation is not a tenant id",
			pathname: "/tenants/new",
			search: "",
			expected: { kind: "tenantCreate" },
		},
		{
			name: "tenant dashboard decodes the id",
			pathname: "/tenants/t%201",
			search: "",
			expected: { kind: "tenantDashboard", tenantId: "t 1" },
		},
		{
			name: "invitation token is read from the query",
			pathname: "/invitations/accept",
			search: "?token=abc",
			expected: { kind: "invitationAccept", token: "abc" },
		},
		{
			name: "invitation without a token has a null token",
			pathname: "/invitations/accept",
			search: "",
			expected: { kind: "invitationAccept", token: null },
		},
		{
			name: "clip candidates of a source media",
			pathname: "/tenants/t1/source-media/m1/clip-candidates",
			search: "",
			expected: { kind: "clipCandidates", tenantId: "t1", sourceMediaId: "m1" },
		},
		{
			name: "subtitles of a clip candidate",
			pathname: "/tenants/t1/clip-candidates/c1/subtitles",
			search: "",
			expected: {
				kind: "clipSubtitles",
				tenantId: "t1",
				clipCandidateId: "c1",
			},
		},
		{
			name: "checks of a clip candidate",
			pathname: "/tenants/t1/clip-candidates/c1/checks",
			search: "",
			expected: { kind: "clipChecks", tenantId: "t1", clipCandidateId: "c1" },
		},
		{
			name: "exports of a tenant",
			pathname: "/tenants/t1/exports",
			search: "",
			expected: { kind: "exports", tenantId: "t1" },
		},
		{
			name: "source media list",
			pathname: "/tenants/t1/source-media",
			search: "",
			expected: { kind: "sourceMedia", tenantId: "t1" },
		},
		{
			name: "source media registration",
			pathname: "/tenants/t1/source-media/new",
			search: "",
			expected: { kind: "sourceMediaNew", tenantId: "t1" },
		},
		{
			name: "style guide list",
			pathname: "/tenants/t1/style-guides",
			search: "",
			expected: { kind: "styleGuides", tenantId: "t1" },
		},
		{
			name: "style guide detail shows its rules by default",
			pathname: "/tenants/t1/style-guides/g1",
			search: "",
			expected: {
				kind: "styleGuideDetail",
				tenantId: "t1",
				styleGuideId: "g1",
				tab: "rules",
			},
		},
		{
			name: "style guide detail with the reference videos tab",
			pathname: "/tenants/t1/style-guides/g1",
			search: "?tab=reference-videos",
			expected: {
				kind: "styleGuideDetail",
				tenantId: "t1",
				styleGuideId: "g1",
				tab: "reference-videos",
			},
		},
		{
			name: "style guide edit",
			pathname: "/tenants/t1/style-guides/g1/edit",
			search: "",
			expected: { kind: "styleGuideEdit", tenantId: "t1", styleGuideId: "g1" },
		},
		{
			name: "reference video registration",
			pathname: "/tenants/t1/style-guides/g1/reference-videos/new",
			search: "",
			expected: {
				kind: "referenceVideoNew",
				tenantId: "t1",
				styleGuideId: "g1",
			},
		},
		{
			name: "profile",
			pathname: "/profile",
			search: "",
			expected: { kind: "profile" },
		},
		{
			name: "logout",
			pathname: "/logout",
			search: "",
			expected: { kind: "logout" },
		},
		{
			name: "unknown path",
			pathname: "/nowhere",
			search: "",
			expected: { kind: "notFound" },
		},
		{
			name: "a malformed percent sequence is not found",
			pathname: "/tenants/%E0%A4%A",
			search: "",
			expected: { kind: "notFound" },
		},
		{
			name: "user list",
			pathname: "/tenants/t1/users",
			search: "",
			expected: { kind: "tenantUsers", tenantId: "t1" },
		},
		{
			name: "user import",
			pathname: "/tenants/t1/users/imports/new",
			search: "",
			expected: { kind: "tenantUserImport", tenantId: "t1" },
		},
		{
			name: "organization list",
			pathname: "/tenants/t1/organizations",
			search: "",
			expected: { kind: "tenantOrganizations", tenantId: "t1" },
		},
		{
			name: "organization import",
			pathname: "/tenants/t1/organizations/imports/new",
			search: "",
			expected: { kind: "tenantOrganizationImport", tenantId: "t1" },
		},
		{
			name: "invitation list",
			pathname: "/tenants/t1/invitations",
			search: "",
			expected: { kind: "tenantInvitations", tenantId: "t1" },
		},
		{
			name: "role list",
			pathname: "/tenants/t1/roles",
			search: "",
			expected: { kind: "tenantRoles", tenantId: "t1" },
		},
		{
			name: "role detail decodes the role id",
			pathname: "/tenants/t1/roles/r%201",
			search: "",
			expected: { kind: "tenantRoleDetail", tenantId: "t1", roleId: "r 1" },
		},
		{
			name: "tenant settings",
			pathname: "/tenants/t1/settings",
			search: "",
			expected: { kind: "tenantSettings", tenantId: "t1" },
		},
		{
			name: "an unknown tenant section is not found",
			pathname: "/tenants/t1/unknown",
			search: "",
			expected: { kind: "notFound" },
		},
		{
			name: "a role path with a further segment is not found",
			pathname: "/tenants/t1/roles/r1/extra",
			search: "",
			expected: { kind: "notFound" },
		},
	])("$name", ({ pathname, search, expected }) => {
		expect(parseRoute(pathname, search)).toEqual(expected);
	});
});

describe("routePaths", () => {
	it.each<{ name: string; build: () => string; expected: string }>([
		{
			name: "invitation link encodes the token",
			build: () => routePaths.invitationAccept("a b&c"),
			expected: "/invitations/accept?token=a%20b%26c",
		},
		{
			name: "tenant section keeps the tenant id encoded",
			build: () => routePaths.tenantSection("t/1", "style-guides"),
			expected: "/tenants/t%2F1/style-guides",
		},
		{
			name: "tenant dashboard",
			build: () => routePaths.tenantDashboard("t1"),
			expected: "/tenants/t1",
		},
	])("$name", ({ build, expected }) => {
		expect(build()).toBe(expected);
	});

	it("paths built by routePaths parse back to the same route", () => {
		const tenantPath = routePaths.tenantDashboard("t 1");
		expect(parseRoute(tenantPath, "")).toEqual({
			kind: "tenantDashboard",
			tenantId: "t 1",
		});
		const invitationPath = routePaths.invitationAccept("x+y");
		const [pathname, search] = invitationPath.split("?");
		expect(parseRoute(pathname ?? "", search ?? "")).toEqual({
			kind: "invitationAccept",
			token: "x+y",
		});
	});
});
