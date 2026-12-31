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
const ownerEmail = "owner@example.com";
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

describe("invitation acceptance then session", () => {
	it("signs the accepted Owner in with the cookie the acceptance returns", async () => {
		const superAdminCookie = cookieOf(
			await call("POST", "/api/session", {
				body: { email: superAdminEmail, password: superAdminPassword },
			}),
		);
		expect(superAdminCookie).not.toBe("");
		const created = await call("POST", "/api/tenants", {
			cookie: superAdminCookie,
			body: {
				name: "Example Tenant",
				sourceMediaRetentionDays: 30,
				ownerEmail,
			},
		});
		expect(created.status).toBe(201);
		const createdBody = (await created.json()) as {
			tenant: { id: string };
			ownerInvitation: { acceptUrl: string };
		};
		const token = tokenOf(createdBody.ownerInvitation.acceptUrl);
		expect(token).not.toBe("");

		const lookup = await call("POST", "/api/invitation-lookups", {
			body: { token },
		});
		expect(lookup.status).toBe(200);

		const accepted = await call("POST", "/api/invitation-acceptances", {
			body: {
				token,
				name: "Example Owner",
				password: "owner-password",
			},
		});
		expect(accepted.status).toBe(201);
		expect(await accepted.clone().json()).toMatchObject({
			user: { email: ownerEmail, displayLanguage: "ja" },
		});
		const ownerCookie = cookieOf(accepted);
		expect(ownerCookie).not.toBe("");

		const session = await call("GET", "/api/session", { cookie: ownerCookie });
		expect(session.status).toBe(200);
		const body = (await session.json()) as {
			grantedPermissions: readonly unknown[];
		};
		expect(body).toMatchObject({
			user: { email: ownerEmail },
			tenant: { id: createdBody.tenant.id, name: "Example Tenant" },
		});
		expect(body.grantedPermissions.length).toBeGreaterThan(0);
	});
});
