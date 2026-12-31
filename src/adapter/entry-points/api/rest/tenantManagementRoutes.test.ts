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

type CallOptions = { body?: unknown; cookie?: string };
const call = (method: string, path: string, options: CallOptions = {}) => {
	const headers: Record<string, string> = { origin };
	if (options.body !== undefined) headers["content-type"] = "application/json";
	if (options.cookie !== undefined)
		headers.cookie = `stylecut_session=${options.cookie}`;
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
const sessionCookieOf = (response: Response): string =>
	/stylecut_session=([^;]+)/.exec(
		response.headers.get("set-cookie") ?? "",
	)?.[1] ?? "";
const createTenant = async (
	superAdminCookie: string,
	name: string,
	email: string,
) => {
	const response = await call("POST", "/api/tenants", {
		cookie: superAdminCookie,
		body: { name, sourceMediaRetentionDays: 30, ownerEmail: email },
	});
	const body = (await response.json()) as {
		tenant: { id: string };
		ownerInvitation: { acceptUrl: string };
	};
	const token =
		new URL(body.ownerInvitation.acceptUrl).searchParams.get("token") ?? "";
	const accepted = await call("POST", "/api/invitation-acceptances", {
		body: {
			token,
			name: "Owner",
			password: "owner-password",
			displayLanguage: "en",
		},
	});
	return { tenantId: body.tenant.id, ownerCookie: sessionCookieOf(accepted) };
};
const countRows = async (table: string) =>
	(
		await testDatabase.db
			.prepare(`SELECT COUNT(*) AS count FROM ${table}`)
			.first<{ count: number }>()
	)?.count ?? 0;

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
		.filter(Boolean);
	await testDatabase.db.batch(
		statements.map((statement) => testDatabase.db.prepare(statement)),
	);
});
afterAll(async () => {
	await testDatabase.dispose();
});

describe("tenant management routes", () => {
	it("returns 404 for another tenant's user on both list and update", async () => {
		const login = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		const superAdminCookie = sessionCookieOf(login);
		const tenantA = await createTenant(
			superAdminCookie,
			"Tenant A",
			"owner-a@example.com",
		);
		const tenantB = await createTenant(
			superAdminCookie,
			"Tenant B",
			"owner-b@example.com",
		);
		const foreign = await testDatabase.db
			.prepare("SELECT id FROM tenant_users WHERE tenant_id = ?")
			.bind(tenantB.tenantId)
			.first<{ id: string }>();
		const listed = await call("GET", `/api/tenants/${tenantB.tenantId}/users`, {
			cookie: tenantA.ownerCookie,
		});
		const patched = await call(
			"PATCH",
			`/api/tenants/${tenantA.tenantId}/users/${foreign?.id}`,
			{ cookie: tenantA.ownerCookie, body: { status: "suspended" } },
		);
		expect(listed.status).toBe(404);
		expect(await listed.json()).toEqual({ error: { code: "not_found" } });
		expect(patched.status).toBe(404);
		expect(await patched.json()).toEqual({ error: { code: "not_found" } });
	});

	it("returns permission_denied for a custom role without user_invitation", async () => {
		const login = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		const tenant = await createTenant(
			sessionCookieOf(login),
			"Tenant C",
			"owner-c@example.com",
		);
		await testDatabase.db
			.prepare(
				"INSERT INTO roles (id, tenant_id, name, kind) VALUES (?, ?, ?, 'custom')",
			)
			.bind("role-empty", tenant.tenantId, "Empty")
			.run();
		const invited = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/invitations`,
			{
				cookie: tenant.ownerCookie,
				body: {
					email: "limited@example.com",
					roleId: "role-empty",
					organizationIds: [],
				},
			},
		);
		const invitation = (await invited.json()) as {
			invitation: { acceptUrl: string };
		};
		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: new URL(invitation.invitation.acceptUrl).searchParams.get(
					"token",
				),
				name: "Limited",
				password: "limited-password",
				displayLanguage: "en",
			},
		});
		const limitedCookie = sessionCookieOf(accepted);
		const organization = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/organizations`,
			{ cookie: limitedCookie, body: { name: "Org A" } },
		);
		const role = await call(
			"PATCH",
			`/api/tenants/${tenant.tenantId}/roles/role-empty`,
			{ cookie: limitedCookie, body: { name: "Changed" } },
		);
		expect(organization.status).toBe(403);
		expect(await organization.json()).toEqual({
			error: { code: "permission_denied" },
		});
		expect(role.status).toBe(403);
		expect(await role.json()).toEqual({ error: { code: "permission_denied" } });
	});

	it("rejects a faulty import without changing any identity row", async () => {
		const login = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		const tenant = await createTenant(
			sessionCookieOf(login),
			"Tenant D",
			"owner-d@example.com",
		);
		const before = await Promise.all(
			[
				"users",
				"tenant_users",
				"tenant_user_organizations",
				"organizations",
				"user_organization_imports",
			].map(countRows),
		);
		const response = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/user-imports`,
			{
				cookie: tenant.ownerCookie,
				body: { kind: "organizations", csv: "name\nOrg A\nOrg A\n" },
			},
		);
		const body = (await response.json()) as {
			error: {
				code: string;
				reason: string;
				rows: { lineNumber: number; reason: string }[];
			};
		};
		const after = await Promise.all(
			[
				"users",
				"tenant_users",
				"tenant_user_organizations",
				"organizations",
				"user_organization_imports",
			].map(countRows),
		);
		expect(response.status).toBe(422);
		expect(body.error).toEqual({
			code: "validation_failed",
			reason: "csv_invalid",
			rows: [{ lineNumber: 3, reason: "name_duplicated" }],
		});
		expect(after).toEqual(before);
	});

	it("registers every row in a correct import", async () => {
		const login = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		const tenant = await createTenant(
			sessionCookieOf(login),
			"Tenant E",
			"owner-e@example.com",
		);
		const before = await countRows("organizations");
		const response = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/user-imports`,
			{
				cookie: tenant.ownerCookie,
				body: { kind: "organizations", csv: "name\nOrg B\nOrg C\n" },
			},
		);
		expect(response.status).toBe(201);
		expect(
			(await response.json()) as { import: { registeredCount: number } },
		).toMatchObject({ import: { registeredCount: 2 } });
		expect(await countRows("organizations")).toBe(before + 2);
	});

	it("protects the last owner and fixed roles", async () => {
		const login = await call("POST", "/api/session", {
			body: { email: superAdminEmail, password: superAdminPassword },
		});
		const tenant = await createTenant(
			sessionCookieOf(login),
			"Tenant F",
			"owner-f@example.com",
		);
		const owner = await testDatabase.db
			.prepare("SELECT id FROM tenant_users WHERE tenant_id = ?")
			.bind(tenant.tenantId)
			.first<{ id: string }>();
		const ownerRole = await testDatabase.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenant.tenantId)
			.first<{ id: string }>();
		const suspended = await call(
			"PATCH",
			`/api/tenants/${tenant.tenantId}/users/${owner?.id}`,
			{ cookie: tenant.ownerCookie, body: { status: "suspended" } },
		);
		const fixedOwner = await call(
			"PATCH",
			`/api/tenants/${tenant.tenantId}/roles/${ownerRole?.id}`,
			{ cookie: tenant.ownerCookie, body: { name: "Changed" } },
		);
		const fixedSuperAdmin = await call(
			"PATCH",
			`/api/tenants/${tenant.tenantId}/roles/role-super-admin`,
			{ cookie: tenant.ownerCookie, body: { name: "Changed" } },
		);
		expect(suspended.status).toBe(409);
		expect(await suspended.json()).toEqual({ error: { code: "last_owner" } });
		expect(fixedOwner.status).toBe(409);
		expect(await fixedOwner.json()).toEqual({ error: { code: "fixed_role" } });
		expect(fixedSuperAdmin.status).toBe(409);
		expect(await fixedSuperAdmin.json()).toEqual({
			error: { code: "fixed_role" },
		});
	});
});
