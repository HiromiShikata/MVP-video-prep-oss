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
let database: TestD1Database;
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
const cookieOf = (response: Response) =>
	/stylecut_session=([^;]+)/.exec(
		response.headers.get("set-cookie") ?? "",
	)?.[1] ?? "";
const tokenOf = (url: string) => new URL(url).searchParams.get("token") ?? "";
const login = async (email: string, password: string) =>
	cookieOf(await call("POST", "/api/session", { body: { email, password } }));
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
	const accepted = await call("POST", "/api/invitation-acceptances", {
		body: {
			token: tokenOf(body.ownerInvitation.acceptUrl),
			name: "Owner",
			password: "owner-password",
			displayLanguage: "en",
		},
	});
	return {
		tenantId: body.tenant.id,
		ownerCookie: cookieOf(accepted),
		ownerEmail: email,
	};
};
const count = async (table: string) =>
	(
		await database.db
			.prepare(`SELECT COUNT(*) AS count FROM ${table}`)
			.first<{ count: number }>()
	)?.count ?? 0;

beforeAll(async () => {
	database = await createTestD1Database();
	env = { DB: database.db } as unknown as Env;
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
	await database.db.batch(
		statements.map((statement) => database.db.prepare(statement)),
	);
});
afterAll(async () => database.dispose());

describe("identity flows", () => {
	it("ends the other session after a password change", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenant = await createTenant(
			superAdminCookie,
			"Password Tenant",
			"password@example.com",
		);
		const otherCookie = await login(tenant.ownerEmail, "owner-password");
		const changed = await call("PATCH", "/api/profile/password", {
			cookie: tenant.ownerCookie,
			body: {
				currentPassword: "owner-password",
				newPassword: "changed-password",
			},
		});
		expect(changed.status).toBe(204);
		expect(
			(await call("GET", "/api/session", { cookie: otherCookie })).status,
		).toBe(401);
		expect(
			(await call("GET", "/api/session", { cookie: tenant.ownerCookie }))
				.status,
		).toBe(200);
	});

	it("accepts one concurrent use of an invitation link", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenant = await createTenant(
			superAdminCookie,
			"Concurrent Tenant",
			"concurrent-owner@example.com",
		);
		const role = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenant.tenantId)
			.first<{ id: string }>();
		const invited = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/invitations`,
			{
				cookie: tenant.ownerCookie,
				body: {
					email: "concurrent@example.com",
					roleId: role?.id,
					organizationIds: [],
				},
			},
		);
		const token = tokenOf(
			((await invited.json()) as { invitation: { acceptUrl: string } })
				.invitation.acceptUrl,
		);
		const before = await Promise.all([
			count("users"),
			count("tenant_users"),
			count("sessions"),
		]);
		const responses = await Promise.all(
			[1, 2].map(() =>
				call("POST", "/api/invitation-acceptances", {
					body: {
						token,
						name: "Concurrent",
						password: "concurrent-password",
						displayLanguage: "en",
					},
				}),
			),
		);
		const statuses = responses.map((response) => response.status).sort();
		expect(statuses).toEqual([201, 409]);
		const refused = responses.find((response) => response.status === 409);
		expect(await refused?.json()).toEqual({
			error: { code: "invitation_used" },
		});
		expect(
			await Promise.all([
				count("users"),
				count("tenant_users"),
				count("sessions"),
			]),
		).toEqual([before[0] + 1, before[1] + 1, before[2] + 1]);
	});

	it("accepts an imported user invitation and permits password sign-in", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenant = await createTenant(
			superAdminCookie,
			"Import Tenant",
			"import-owner@example.com",
		);
		const organization = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/organizations`,
			{ cookie: tenant.ownerCookie, body: { name: "Org A" } },
		);
		expect(organization.status).toBe(201);
		const role = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenant.tenantId)
			.first<{ id: string }>();
		const imported = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/user-imports`,
			{
				cookie: tenant.ownerCookie,
				body: {
					kind: "users",
					roleId: role?.id,
					csv: "email,name,organizationName\nimported@example.com,Imported,Org A\n",
				},
			},
		);
		expect(imported.status).toBe(201);
		const body = (await imported.json()) as {
			invitations: { acceptUrl: string }[];
		};
		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: tokenOf(body.invitations[0]?.acceptUrl ?? ""),
				name: "Imported",
				password: "imported-password",
				displayLanguage: "en",
			},
		});
		expect(accepted.status).toBe(201);
		expect(
			(
				await call("POST", "/api/session", {
					body: {
						email: "imported@example.com",
						password: "imported-password",
					},
				})
			).status,
		).toBe(201);
	});

	it("accepts an existing passwordless user without a current password", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenant = await createTenant(
			superAdminCookie,
			"Passwordless Tenant",
			"passwordless-owner@example.com",
		);
		await database.db
			.prepare(
				"INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (?, ?, ?, ?, NULL, 'member')",
			)
			.bind(
				"passwordless-user",
				"passwordless@example.com",
				"Passwordless",
				"en",
			)
			.run();
		const role = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenant.tenantId)
			.first<{ id: string }>();
		const invitation = await call(
			"POST",
			`/api/tenants/${tenant.tenantId}/invitations`,
			{
				cookie: tenant.ownerCookie,
				body: {
					email: "passwordless@example.com",
					roleId: role?.id,
					organizationIds: [],
				},
			},
		);
		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: tokenOf(
					((await invitation.json()) as { invitation: { acceptUrl: string } })
						.invitation.acceptUrl,
				),
				name: "Passwordless",
				password: "new-password",
				displayLanguage: "en",
			},
		});
		expect(accepted.status).toBe(201);
		expect(
			(
				await call("POST", "/api/session", {
					body: { email: "passwordless@example.com", password: "new-password" },
				})
			).status,
		).toBe(201);
	});

	it("cancels a link and rejects repeated, unauthorized and cross-tenant cancellation", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenantA = await createTenant(
			superAdminCookie,
			"Cancel Tenant A",
			"cancel-a@example.com",
		);
		const tenantB = await createTenant(
			superAdminCookie,
			"Cancel Tenant B",
			"cancel-b@example.com",
		);
		const roleA = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenantA.tenantId)
			.first<{ id: string }>();
		const invitation = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations`,
			{
				cookie: tenantA.ownerCookie,
				body: {
					email: "cancel-flow@example.com",
					roleId: roleA?.id,
					organizationIds: [],
				},
			},
		);
		const invitationBody = (await invitation.json()) as {
			invitation: { id: string; acceptUrl: string };
		};
		await database.db
			.prepare(
				"INSERT INTO roles (id, tenant_id, name, kind) VALUES (?, ?, ?, 'custom')",
			)
			.bind("role-no-invite", tenantA.tenantId, "No Invite")
			.run();
		const limitedInvitation = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations`,
			{
				cookie: tenantA.ownerCookie,
				body: {
					email: "no-invite@example.com",
					roleId: "role-no-invite",
					organizationIds: [],
				},
			},
		);
		const limitedAccepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token: tokenOf(
					(
						(await limitedInvitation.json()) as {
							invitation: { acceptUrl: string };
						}
					).invitation.acceptUrl,
				),
				name: "No Invite",
				password: "no-invite-password",
				displayLanguage: "en",
			},
		});
		const refused = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations/${invitationBody.invitation.id}/cancel`,
			{ cookie: cookieOf(limitedAccepted) },
		);
		expect(refused.status).toBe(403);
		expect(await refused.json()).toEqual({
			error: { code: "permission_denied" },
		});
		const cancelled = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations/${invitationBody.invitation.id}/cancel`,
			{ cookie: tenantA.ownerCookie },
		);
		expect(cancelled.status).toBe(200);
		expect(
			(
				await call(
					"POST",
					`/api/tenants/${tenantA.tenantId}/invitations/${invitationBody.invitation.id}/cancel`,
					{ cookie: tenantA.ownerCookie },
				)
			).status,
		).toBe(409);
		expect(
			(
				await call("POST", "/api/invitation-acceptances", {
					body: {
						token: tokenOf(invitationBody.invitation.acceptUrl),
						name: "Cancel",
						password: "cancel-password",
						displayLanguage: "en",
					},
				})
			).status,
		).toBe(410);
		const roleB = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenantB.tenantId)
			.first<{ id: string }>();
		const foreign = await call(
			"POST",
			`/api/tenants/${tenantB.tenantId}/invitations`,
			{
				cookie: tenantB.ownerCookie,
				body: {
					email: "foreign-cancel@example.com",
					roleId: roleB?.id,
					organizationIds: [],
				},
			},
		);
		const foreignId = ((await foreign.json()) as { invitation: { id: string } })
			.invitation.id;
		const crossTenant = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations/${foreignId}/cancel`,
			{ cookie: tenantA.ownerCookie },
		);
		expect(crossTenant.status).toBe(404);
		expect(await crossTenant.json()).toEqual({ error: { code: "not_found" } });
	});
	it("rejects cancelling another tenant's link as not found", async () => {
		const superAdminCookie = await login(superAdminEmail, superAdminPassword);
		const tenantA = await createTenant(
			superAdminCookie,
			"Cross Cancel Tenant A",
			"cross-cancel-a@example.com",
		);
		const tenantB = await createTenant(
			superAdminCookie,
			"Cross Cancel Tenant B",
			"cross-cancel-b@example.com",
		);
		const roleB = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenantB.tenantId)
			.first<{ id: string }>();
		const foreign = await call(
			"POST",
			`/api/tenants/${tenantB.tenantId}/invitations`,
			{
				cookie: tenantB.ownerCookie,
				body: {
					email: "foreign-cancel@example.com",
					roleId: roleB?.id,
					organizationIds: [],
				},
			},
		);
		const foreignId = ((await foreign.json()) as { invitation: { id: string } })
			.invitation.id;
		const crossTenant = await call(
			"POST",
			`/api/tenants/${tenantA.tenantId}/invitations/${foreignId}/cancel`,
			{ cookie: tenantA.ownerCookie },
		);
		expect(crossTenant.status).toBe(404);
		expect(await crossTenant.json()).toEqual({ error: { code: "not_found" } });
	});
});
