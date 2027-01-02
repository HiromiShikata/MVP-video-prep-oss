import { describe, expect, it } from "vitest";
import type { SessionLoadState } from "../session/sessionLoadState";
import type { SessionState } from "../session/session";
import { decideRouteDecision, homePath } from "./redirect";
import type { Route } from "./routes";

const superAdmin: SessionState = {
	user: {
		id: "u1",
		name: "A",
		email: "a@example.com",
		displayLanguage: "ja",
		accountKind: "superAdmin",
	},
	tenant: null,
	grantedPermissions: [],
};
const member: SessionState = {
	user: {
		id: "u2",
		name: "B",
		email: "b@example.com",
		displayLanguage: "ja",
		accountKind: "member",
	},
	tenant: { id: "t1", name: "Tenant" },
	grantedPermissions: [],
};

const signedInAsSuperAdmin: SessionLoadState = {
	status: "signedIn",
	session: superAdmin,
};
const signedInAsMember: SessionLoadState = {
	status: "signedIn",
	session: member,
};

describe("homePath", () => {
	it.each<{ name: string; state: SessionLoadState; expected: string }>([
		{
			name: "SuperAdmin lands on the tenant list",
			state: signedInAsSuperAdmin,
			expected: "/tenants",
		},
		{
			name: "member lands on the tenant dashboard",
			state: signedInAsMember,
			expected: "/tenants/t1",
		},
	])("$name", ({ state, expected }) => {
		if (state.status !== "signedIn") {
			throw new Error("test state must be signed in");
		}
		expect(homePath(state)).toBe(expected);
	});
});

describe("decideRouteDecision", () => {
	const cases: ReadonlyArray<{
		name: string;
		route: Route;
		state: SessionLoadState;
		expected: ReturnType<typeof decideRouteDecision>;
	}> = [
		{
			name: "signed-out protected screen goes to login",
			route: { kind: "profile" },
			state: { status: "signedOut" },
			expected: { kind: "redirect", path: "/login" },
		},
		{
			name: "loading protected screen renders its loading state",
			route: { kind: "profile" },
			state: { status: "loading" },
			expected: { kind: "render" },
		},
		{
			name: "signed-in profile renders",
			route: { kind: "profile" },
			state: signedInAsMember,
			expected: { kind: "render" },
		},
		{
			name: "member opening the tenant list is sent home",
			route: { kind: "tenants" },
			state: signedInAsMember,
			expected: { kind: "redirect", path: "/tenants/t1" },
		},
		{
			name: "SuperAdmin renders the tenant creation",
			route: { kind: "tenantCreate" },
			state: signedInAsSuperAdmin,
			expected: { kind: "render" },
		},
		{
			name: "signed-in user on login is sent home",
			route: { kind: "login" },
			state: signedInAsMember,
			expected: { kind: "redirect", path: "/tenants/t1" },
		},
		{
			name: "signed-out user renders login",
			route: { kind: "login" },
			state: { status: "signedOut" },
			expected: { kind: "render" },
		},
		{
			name: "root with a signed-out user goes to login",
			route: { kind: "root" },
			state: { status: "signedOut" },
			expected: { kind: "redirect", path: "/login" },
		},
		{
			name: "root with a SuperAdmin goes to the tenant list",
			route: { kind: "root" },
			state: signedInAsSuperAdmin,
			expected: { kind: "redirect", path: "/tenants" },
		},
		{
			name: "invitation acceptance is public",
			route: { kind: "invitationAccept", token: "t" },
			state: { status: "signedOut" },
			expected: { kind: "render" },
		},
		{
			name: "logout always renders its own action",
			route: { kind: "logout" },
			state: signedInAsMember,
			expected: { kind: "render" },
		},
	];

	it.each(cases)("$name", ({ route, state, expected }) => {
		expect(decideRouteDecision(route, state)).toEqual(expected);
	});
});
