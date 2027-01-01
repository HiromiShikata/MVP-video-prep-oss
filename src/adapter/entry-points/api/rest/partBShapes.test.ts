import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildFirstSuperAdminSql } from "../../../../../scripts/createFirstSuperAdmin";
import { WebCryptoPasswordHasher } from "../../../external/WebCryptoPasswordHasher";
import {
	createTestD1Database,
	type TestD1Database,
} from "../../../repository/d1/createTestD1Database";
import type { Env } from "../../../../worker/env";
import { app } from "../../../../worker/index";

const origin = "https://example.com";
const superAdminEmail = "admin@example.com";
const superAdminPassword = "admin-password";
let database: TestD1Database;
let env: Env;
let superAdminCookie = "";
let tenantId = "";
let ownerCookie = "";
let ownerToken = "";

const call = (
	method: string,
	path: string,
	body?: unknown,
	cookie?: string,
) => {
	const headers: Record<string, string> = { origin };
	if (body !== undefined) headers["content-type"] = "application/json";
	if (cookie !== undefined) headers.cookie = `stylecut_session=${cookie}`;
	return app.request(
		`${origin}${path}`,
		{
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body),
		},
		env,
	);
};
const cookieOf = (response: Response) =>
	/stylecut_session=([^;]+)/.exec(
		response.headers.get("set-cookie") ?? "",
	)?.[1] ?? "";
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
		name: "Example Admin",
		passwordHash,
		userId: "user-admin",
		userRoleId: "user-role-admin",
		superAdminRoleId: "role-admin",
	})
		.split(";\n")
		.map((statement) => statement.trim())
		.filter(Boolean);
	await database.db.batch(
		statements.map((statement) => database.db.prepare(statement)),
	);
	superAdminCookie = cookieOf(
		await call("POST", "/api/session", {
			email: superAdminEmail,
			password: superAdminPassword,
		}),
	);
	const tenantResponse = await call(
		"POST",
		"/api/tenants",
		{
			name: "Example Tenant",
			sourceMediaRetentionDays: 30,
			ownerEmail: "owner@example.com",
		},
		superAdminCookie,
	);
	const tenantBody = (await tenantResponse.json()) as {
		tenant: { id: string };
		ownerInvitation: { acceptUrl: string };
	};
	tenantId = tenantBody.tenant.id;
	ownerToken =
		new URL(tenantBody.ownerInvitation.acceptUrl).searchParams.get("token") ??
		"";
	const accepted = await call("POST", "/api/invitation-acceptances", {
		token: ownerToken,
		name: "Example Owner",
		password: "owner-password",
		displayLanguage: "en",
	});
	ownerCookie = cookieOf(accepted);
});
afterAll(async () => database.dispose());

describe("session summary response shapes", () => {
	it("returns the combined shape for session creation and reads", async () => {
		const created = await call("POST", "/api/session", {
			email: superAdminEmail,
			password: superAdminPassword,
		});
		expect(created.status).toBe(201);
		expect(await created.json()).toMatchObject({
			user: {
				id: "user-admin",
				name: "Example Admin",
				email: superAdminEmail,
				displayLanguage: expect.any(String),
				accountKind: "superAdmin",
			},
			tenant: null,
			grantedPermissions: expect.any(Array),
		});
		const read = await call("GET", "/api/session", undefined, superAdminCookie);
		expect(read.status).toBe(200);
		expect(await read.json()).toMatchObject({
			tenant: null,
			grantedPermissions: expect.any(Array),
		});
	});
	it("returns the combined shape after invitation acceptance", async () => {
		const role = await database.db
			.prepare("SELECT id FROM roles WHERE tenant_id = ? AND kind = 'owner'")
			.bind(tenantId)
			.first<{ id: string }>();
		const invitation = await call(
			"POST",
			`/api/tenants/${tenantId}/invitations`,
			{
				email: "second-owner@example.com",
				roleId: role?.id,
				organizationIds: [],
			},
			ownerCookie,
		);
		const invitationBody = (await invitation.json()) as {
			invitation: { acceptUrl: string };
		};
		const token =
			new URL(invitationBody.invitation.acceptUrl).searchParams.get("token") ??
			"";
		const response = await call("POST", "/api/invitation-acceptances", {
			token,
			name: "Example Owner Two",
			password: "owner-password-two",
			displayLanguage: "en",
		});
		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({
			user: { email: "second-owner@example.com", accountKind: "member" },
			tenant: { id: tenantId, name: "Example Tenant" },
			grantedPermissions: expect.any(Array),
		});
	});
});

describe("role response shapes", () => {
	it("creates a role with empty defaults and returns its detail", async () => {
		const created = await call(
			"POST",
			`/api/tenants/${tenantId}/roles`,
			{ name: "Example Role" },
			ownerCookie,
		);
		expect(created.status).toBe(201);
		const createdBody = (await created.json()) as {
			role: { id: string; permissions: unknown[] };
		};
		expect(createdBody.role.permissions).toEqual([]);
		const detail = await call(
			"GET",
			`/api/tenants/${tenantId}/roles/${createdBody.role.id}`,
			undefined,
			ownerCookie,
		);
		expect(detail.status).toBe(200);
		expect(await detail.json()).toEqual({
			role: {
				id: createdBody.role.id,
				name: "Example Role",
				kind: "custom",
				memberCount: 0,
			},
			permissions: [],
			organizationIds: [],
		});
		const missing = await call(
			"POST",
			`/api/tenants/${tenantId}/roles`,
			{},
			ownerCookie,
		);
		expect(missing.status).toBe(400);
		expect(await missing.json()).toEqual({
			error: { code: "invalid_request" },
		});
	});
	it("returns not_found for an unknown role", async () => {
		const response = await call(
			"GET",
			`/api/tenants/${tenantId}/roles/missing`,
			undefined,
			ownerCookie,
		);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({
			error: { code: "not_found", reason: "role_target_not_found" },
		});
	});
});

describe("user import dry-run response shapes", () => {
	it("validates without changing identity tables and reports rowCount", async () => {
		const before = await Promise.all([
			count("users"),
			count("invitations"),
			count("user_organization_imports"),
			count("organizations"),
		]);
		const response = await call(
			"POST",
			`/api/tenants/${tenantId}/user-imports`,
			{ kind: "organizations", csv: "name\nExample Org\n", dryRun: true },
			ownerCookie,
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ rowCount: 1 });
		expect(
			await Promise.all([
				count("users"),
				count("invitations"),
				count("user_organization_imports"),
				count("organizations"),
			]),
		).toEqual(before);
	});
	it("maps faulty import rows to rowNumber", async () => {
		const response = await call(
			"POST",
			`/api/tenants/${tenantId}/user-imports`,
			{
				kind: "organizations",
				csv: "name\nExisting\nExisting\n",
				dryRun: true,
			},
			ownerCookie,
		);
		expect(response.status).toBe(422);
		expect(await response.json()).toEqual({
			error: {
				code: "validation_failed",
				reason: "csv_invalid",
				rows: [{ rowNumber: 3, reason: "name_duplicated" }],
			},
		});
	});
	it("registers a non-dry-run import with rowCount", async () => {
		const response = await call(
			"POST",
			`/api/tenants/${tenantId}/user-imports`,
			{ kind: "organizations", csv: "name\nRegistered Org\n", dryRun: false },
			ownerCookie,
		);
		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({
			rowCount: 1,
			import: { registeredCount: 1 },
			invitations: [],
		});
	});
	it("rejects a non-boolean dryRun", async () => {
		const response = await call(
			"POST",
			`/api/tenants/${tenantId}/user-imports`,
			{ kind: "organizations", csv: "name\nExample Invalid\n", dryRun: "true" },
			ownerCookie,
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: { code: "invalid_request" },
		});
	});
});
