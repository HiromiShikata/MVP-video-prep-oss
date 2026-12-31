import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../../../../worker/index";
import type { Env } from "../../../../worker/env";
import { buildFirstSuperAdminSql } from "../../../../../scripts/createFirstSuperAdmin";
import { WebCryptoPasswordHasher } from "../../../external/WebCryptoPasswordHasher";
import {
	createTestD1Database,
	type TestD1Database,
} from "../../../repository/d1/createTestD1Database";

const origin = "https://stylecut.test";
const superAdminEmail = "superadmin@example.com";
const superAdminPassword = "super-admin-password";

let testDatabase: TestD1Database;
let env: Env;

beforeAll(async () => {
	testDatabase = await createTestD1Database();
	env = { DB: testDatabase.db } as unknown as Env;
	const passwordHash = await new WebCryptoPasswordHasher().hash(
		superAdminPassword,
	);
	const statements = buildFirstSuperAdminSql({
		email: superAdminEmail,
		name: "Super Admin",
		passwordHash,
		userId: "user-super-admin",
		userRoleId: "user-role-super-admin",
		superAdminRoleId: "role-super-admin",
	})
		.split(";\n")
		.map((statement) => statement.trim())
		.filter((statement) => statement !== "");
	await testDatabase.db.batch(
		statements.map((statement) => testDatabase.db.prepare(statement)),
	);
});

afterAll(async () => {
	await testDatabase.dispose();
});

type CallOptions = { body?: unknown; cookie?: string; requestOrigin?: string };

const call = (method: string, path: string, options: CallOptions = {}) => {
	const headers: Record<string, string> = {
		origin: options.requestOrigin ?? origin,
	};
	if (options.body !== undefined) {
		headers["content-type"] = "application/json";
	}
	if (options.cookie !== undefined) {
		headers.cookie = `stylecut_session=${options.cookie}`;
	}
	return app.request(
		`${origin}${path}`,
		{
			method,
			headers,
			body:
				options.body === undefined ? undefined : JSON.stringify(options.body),
		},
		env,
	);
};

const sessionCookieOf = (response: Response): string => {
	const header = response.headers.get("set-cookie") ?? "";
	const match = /stylecut_session=([^;]+)/.exec(header);
	if (match?.[1] === undefined) {
		throw new Error(`no session cookie in ${header}`);
	}
	return match[1];
};

const tokenOf = (acceptUrl: string): string =>
	new URL(acceptUrl).searchParams.get("token") ?? "";

const state = {
	superAdminCookie: "",
	tenantAId: "",
	tenantBId: "",
	ownerCookie: "",
	ownerInvitationId: "",
	ownerToken: "",
	teammateCookie: "",
	teammateInvitationId: "",
	teammateToken: "",
};

describe("session routes", () => {
	it("answers an unknown email and a wrong password with the same error", async () => {
		const unknown = await call("POST", "/api/session", {
			body: { email: "nobody@example.com", password: "whatever-password" },
		});
		const wrong = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: "wrong-password-x" },
		});
		expect(unknown.status).toBe(401);
		expect(wrong.status).toBe(401);
		expect(await unknown.json()).toEqual(await wrong.json());
	});

	it("signs the SuperAdmin in with an HttpOnly, Secure, SameSite=Lax session cookie", async () => {
		const response = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		expect(response.status).toBe(201);
		const header = response.headers.get("set-cookie") ?? "";
		expect(header).toContain("HttpOnly");
		expect(header).toContain("Secure");
		expect(header.toLowerCase()).toContain("samesite=lax");
		state.superAdminCookie = sessionCookieOf(response);
	});

	it("refuses a state-changing call whose Origin is missing or different", async () => {
		const otherOrigin = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
			requestOrigin: "https://evil.test",
		});
		expect(otherOrigin.status).toBe(403);
		expect(await otherOrigin.json()).toEqual({
			error: { code: "origin_not_allowed" },
		});
	});

	it("refuses a read without a session", async () => {
		const response = await call("GET", "/api/session");
		expect(response.status).toBe(401);
	});

	it("returns the current user on GET /api/session", async () => {
		const response = await call("GET", "/api/session", {
			cookie: state.superAdminCookie,
		});
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			user: { email: superAdminEmail, accountKind: "superAdmin" },
		});
	});
});

describe("tenant and invitation routes", () => {
	it("creates a tenant and shows the owner invitation link once, storing only the token hash", async () => {
		const response = await call("POST", "/api/tenants", {
			cookie: state.superAdminCookie,
			body: {
				name: "Client A",
				sourceMediaRetentionDays: 30,
				ownerEmail: "owner-a@example.com",
			},
		});
		expect(response.status).toBe(201);
		const body = (await response.json()) as {
			tenant: { id: string };
			ownerInvitation: { id: string; acceptUrl: string };
		};
		state.tenantAId = body.tenant.id;
		state.ownerInvitationId = body.ownerInvitation.id;
		state.ownerToken = tokenOf(body.ownerInvitation.acceptUrl);
		expect(state.ownerToken).not.toBe("");
		const stored = await testDatabase.db
			.prepare("SELECT token_hash FROM invitations WHERE id = ?")
			.bind(state.ownerInvitationId)
			.first<{ token_hash: string }>();
		expect(stored?.token_hash).not.toBe(state.ownerToken);
		expect(stored?.token_hash).not.toContain(state.ownerToken);

		const listed = await call(
			"GET",
			`/api/tenants/${state.tenantAId}/invitations`,
			{ cookie: state.superAdminCookie },
		);
		const listText = await listed.text();
		expect(listed.status).toBe(200);
		expect(listText).not.toContain(state.ownerToken);
		expect(listText).not.toContain("tokenHash");
		expect(listText).not.toContain("acceptUrl");
	});

	it("looks up a valid invitation and then accepts it, opening a session for the owner", async () => {
		const lookup = await call("POST", "/api/invitation-lookups", {
			body: { token: state.ownerToken },
		});
		expect(lookup.status).toBe(200);
		expect(await lookup.json()).toMatchObject({
			tenantName: "Client A",
			email: "owner-a@example.com",
			accountExists: false,
		});

		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: state.ownerToken,
				name: "Owner A",
				password: "owner-password-a",
				displayLanguage: "en",
			},
		});
		expect(accepted.status).toBe(201);
		state.ownerCookie = sessionCookieOf(accepted);
		const session = await call("GET", "/api/session", {
			cookie: state.ownerCookie,
		});
		expect(await session.json()).toMatchObject({
			user: { email: "owner-a@example.com" },
		});
	});

	it("lets the Owner read their tenant, and returns 404 for another tenant entered directly", async () => {
		const other = await call("POST", "/api/tenants", {
			cookie: state.superAdminCookie,
			body: {
				name: "Client B",
				sourceMediaRetentionDays: 7,
				ownerEmail: "owner-b@example.com",
			},
		});
		state.tenantBId = (
			(await other.json()) as { tenant: { id: string } }
		).tenant.id;

		const own = await call("GET", `/api/tenants/${state.tenantAId}`, {
			cookie: state.ownerCookie,
		});
		expect(own.status).toBe(200);
		expect(await own.json()).toMatchObject({ tenant: { name: "Client A" } });

		const crossTenant = await call("GET", `/api/tenants/${state.tenantBId}`, {
			cookie: state.ownerCookie,
		});
		const crossTenantInvitations = await call(
			"GET",
			`/api/tenants/${state.tenantBId}/invitations`,
			{ cookie: state.ownerCookie },
		);
		expect(crossTenant.status).toBe(404);
		expect(crossTenantInvitations.status).toBe(404);
		expect(await crossTenant.json()).toEqual({ error: { code: "not_found" } });
	});

	it("lists a tenant for its Owner only, and refuses a non-SuperAdmin from creating a tenant", async () => {
		const list = await call("GET", "/api/tenants", {
			cookie: state.ownerCookie,
		});
		expect(await list.json()).toMatchObject({
			total: 1,
			items: [{ id: state.tenantAId }],
		});
		const refused = await call("POST", "/api/tenants", {
			cookie: state.ownerCookie,
			body: {
				name: "X",
				sourceMediaRetentionDays: 1,
				ownerEmail: "x@example.com",
			},
		});
		expect(refused.status).toBe(403);
	});

	it("refuses an invalid tenant update with a validation error and applies a valid one", async () => {
		const invalid = await call("PATCH", `/api/tenants/${state.tenantAId}`, {
			cookie: state.ownerCookie,
			body: { sourceMediaRetentionDays: 0 },
		});
		expect(invalid.status).toBe(422);
		const valid = await call("PATCH", `/api/tenants/${state.tenantAId}`, {
			cookie: state.ownerCookie,
			body: { name: "Client A Renamed", sourceMediaRetentionDays: 45 },
		});
		expect(valid.status).toBe(200);
		expect(await valid.json()).toMatchObject({
			tenant: { name: "Client A Renamed", sourceMediaRetentionDays: 45 },
		});
	});

	it("invites a teammate with a role limited to one organization, who is then refused tenant settings", async () => {
		await testDatabase.db.batch([
			testDatabase.db
				.prepare(
					"INSERT INTO organizations (id, tenant_id, name, status) VALUES ('org-a1', ?, 'Team One', 'active')",
				)
				.bind(state.tenantAId),
			testDatabase.db
				.prepare(
					"INSERT INTO organizations (id, tenant_id, name, status) VALUES ('org-a2', ?, 'Team Two', 'active')",
				)
				.bind(state.tenantAId),
			testDatabase.db
				.prepare(
					"INSERT INTO roles (id, tenant_id, name, kind) VALUES ('role-viewer-a', ?, 'Viewer', 'custom')",
				)
				.bind(state.tenantAId),
			testDatabase.db.prepare(
				"INSERT INTO role_permissions (id, role_id, permission_code, operations, visible_scope) VALUES ('rp-viewer-a', 'role-viewer-a', 'user_invitation', '[\"view\"]', 'organization')",
			),
		]);
		const invited = await call(
			"POST",
			`/api/tenants/${state.tenantAId}/invitations`,
			{
				cookie: state.ownerCookie,
				body: {
					email: "teammate@example.com",
					roleId: "role-viewer-a",
					organizationIds: ["org-a1"],
				},
			},
		);
		expect(invited.status).toBe(201);
		const invitation = (await invited.json()) as {
			invitation: { id: string; acceptUrl: string };
		};
		state.teammateInvitationId = invitation.invitation.id;
		state.teammateToken = tokenOf(invitation.invitation.acceptUrl);

		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: state.teammateToken,
				name: "Teammate",
				password: "teammate-password",
				displayLanguage: "ja",
			},
		});
		expect(accepted.status).toBe(201);
		state.teammateCookie = sessionCookieOf(accepted);
		const settings = await call("PATCH", `/api/tenants/${state.tenantAId}`, {
			cookie: state.teammateCookie,
			body: { name: "Hijacked" },
		});
		expect(settings.status).toBe(403);
		expect(await settings.json()).toMatchObject({
			error: { code: "permission_denied" },
		});
	});

	it("refuses a used invitation and an expired invitation with their reasons", async () => {
		const reused = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: state.teammateToken,
				name: "Again",
				password: "another-password",
				displayLanguage: "ja",
			},
		});
		expect(reused.status).toBe(409);
		expect(await reused.json()).toMatchObject({
			error: { code: "invitation_used" },
		});

		const invited = await call(
			"POST",
			`/api/tenants/${state.tenantAId}/invitations`,
			{
				cookie: state.ownerCookie,
				body: {
					email: "late@example.com",
					roleId: "role-viewer-a",
					organizationIds: [],
				},
			},
		);
		const late = (await invited.json()) as {
			invitation: { id: string; acceptUrl: string };
		};
		await testDatabase.db
			.prepare(
				"UPDATE invitations SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?",
			)
			.bind(late.invitation.id)
			.run();
		const expired = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: tokenOf(late.invitation.acceptUrl),
				name: "Late",
				password: "late-password-1",
				displayLanguage: "en",
			},
		});
		expect(expired.status).toBe(410);
		expect(await expired.json()).toMatchObject({
			error: { code: "invitation_expired" },
		});
	});

	it("refuses a suspended member on the tenant URL even with a valid session", async () => {
		await testDatabase.db
			.prepare(
				"UPDATE tenant_users SET status = 'suspended' WHERE tenant_id = ? AND user_id IN (SELECT id FROM users WHERE email = 'teammate@example.com')",
			)
			.bind(state.tenantAId)
			.run();
		const response = await call("GET", `/api/tenants/${state.tenantAId}`, {
			cookie: state.teammateCookie,
		});
		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({
			error: { code: "suspended_user" },
		});
	});
});

describe("profile and session lifecycle", () => {
	it("changes the password only with the correct current password, then signs in with the new one", async () => {
		const wrong = await call("PUT", "/api/profile/password", {
			cookie: state.ownerCookie,
			body: {
				currentPassword: "not-the-password",
				newPassword: "owner-password-new",
			},
		});
		expect(wrong.status).toBe(403);
		const changed = await call("PUT", "/api/profile/password", {
			cookie: state.ownerCookie,
			body: {
				currentPassword: "owner-password-a",
				newPassword: "owner-password-new",
			},
		});
		expect(changed.status).toBe(204);
		const signedIn = await call("POST", "/api/session", {
			body: { email: "owner-a@example.com", password: "owner-password-new" },
		});
		expect(signedIn.status).toBe(201);
	});

	it("updates the profile name and rejects an unknown display language", async () => {
		const renamed = await call("PATCH", "/api/profile", {
			cookie: state.ownerCookie,
			body: { name: "Owner Renamed", displayLanguage: "ja" },
		});
		expect(renamed.status).toBe(200);
		expect(await renamed.json()).toMatchObject({
			user: { name: "Owner Renamed", displayLanguage: "ja" },
		});
		const invalid = await call("PATCH", "/api/profile", {
			cookie: state.ownerCookie,
			body: { displayLanguage: "fr" },
		});
		expect(invalid.status).toBe(422);
	});

	it("ends the session on DELETE /api/session so the old cookie stops working", async () => {
		const ended = await call("DELETE", "/api/session", {
			cookie: state.teammateCookie,
		});
		expect(ended.status).toBe(204);
		const after = await call("GET", "/api/session", {
			cookie: state.teammateCookie,
		});
		expect(after.status).toBe(401);
	});

	it("serves the health route outside the API session rules", async () => {
		const response = await app.request(`${origin}/api/health`, {}, env);
		expect(await response.json()).toEqual({
			product: "StyleCut",
			status: "ok",
		});
	});
});
