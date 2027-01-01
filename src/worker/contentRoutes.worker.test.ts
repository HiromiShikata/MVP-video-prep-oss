import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebCryptoPasswordHasher } from "../adapter/external/WebCryptoPasswordHasher";
import type { Env } from "./env";
import worker from "./index";

const origin = "https://stylecut.test";
const tenantId = "tenant-a";
const email = "owner@example.com";
const password = "owner-password";
const tenantUserId = "tenant-user-a";
const persistDirectory = mkdtempSync(join(tmpdir(), "stylecut-worker-test-"));

let env: Env;
let disposePlatform: (() => Promise<void>) | undefined;

const applyMigrations = async (database: D1Database): Promise<void> => {
	for (const file of readdirSync(join(process.cwd(), "migrations"))
		.filter((name) => name.endsWith(".sql"))
		.sort()) {
		const sql = readFileSync(join(process.cwd(), "migrations", file), "utf8");
		// One batch per file: each D1 round trip is slow on a loaded host.
		await database.batch(
			sql
				.split(";")
				.map((value) => value.trim())
				.filter((value) => value.length > 0)
				.map((statement) => database.prepare(statement)),
		);
	}
};

const seedIdentity = async (database: D1Database): Promise<void> => {
	const passwordHash = await new WebCryptoPasswordHasher().hash(password);
	const statements = [
		database
			.prepare(
				"INSERT INTO tenants (id, name, status, source_media_retention_days, created_at) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(tenantId, "Example Tenant", "active", 30, "2026-01-01T00:00:00Z"),
		database
			.prepare(
				"INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind("user-a", email, "Example Owner", "en", passwordHash, "member"),
		database
			.prepare(
				"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?)",
			)
			.bind(tenantUserId, tenantId, "user-a", "active"),
		database
			.prepare(
				"INSERT INTO roles (id, tenant_id, name, kind) VALUES (?, ?, ?, ?)",
			)
			.bind("role-owner-a", tenantId, "Owner", "owner"),
		database
			.prepare(
				"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES (?, ?, ?, ?)",
			)
			.bind("tenant-user-role-a", tenantId, tenantUserId, "role-owner-a"),
	];
	for (const statement of statements) await statement.run();
};

const cookieFrom = (response: Response): string => {
	const match = /stylecut_session=([^;]+)/.exec(
		response.headers.get("set-cookie") ?? "",
	);
	if (match?.[1] === undefined) throw new Error("Missing session cookie");
	return match[1];
};

const request = async (
	path: string,
	init: RequestInit = {},
	cookie?: string,
): Promise<Response> =>
	await worker.request(
		`${origin}${path}`,
		{
			...init,
			headers: {
				origin,
				...(init.headers ?? {}),
				...(cookie ? { cookie: `stylecut_session=${cookie}` } : {}),
			},
		},
		env,
	);

beforeAll(async () => {
	const platform = await getPlatformProxy({
		persist: { path: persistDirectory },
		remoteBindings: false,
	});
	disposePlatform = platform.dispose;
	if (!("DB" in platform.env) || !("MEDIA" in platform.env)) {
		throw new Error("Missing local platform bindings");
	}
	env = platform.env as unknown as Env;
	await applyMigrations(env.DB);
	await seedIdentity(env.DB);
});

afterAll(async () => {
	if (disposePlatform !== undefined) await disposePlatform();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("worker content route flow", () => {
	it("registers a style guide and source media through the worker session", async () => {
		const session = await request("/api/session", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password }),
		});
		expect([200, 201]).toContain(session.status);
		const cookie = cookieFrom(session);

		const styleGuideResponse = await request(
			`/api/tenants/${tenantId}/style-guides`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ name: "Example Style Guide" }),
			},
			cookie,
		);
		expect(styleGuideResponse.status).toBe(201);
		expect((await styleGuideResponse.json()) as { id: string }).toEqual(
			expect.objectContaining({ id: expect.any(String) }),
		);

		const mediaResponse = await request(
			`/api/tenants/${tenantId}/source-media`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					name: "Example Recording",
					durationSeconds: 120,
					rightsConfirmed: true,
					contentType: "video/mp4",
				}),
			},
			cookie,
		);
		expect(mediaResponse.status).toBe(201);
		const media = (await mediaResponse.json()) as { id: string };
		expect(media.id).toEqual(expect.any(String));

		const listResponse = await request(
			`/api/tenants/${tenantId}/source-media`,
			{},
			cookie,
		);
		expect(listResponse.status).toBe(200);
		expect(await listResponse.json()).toEqual({
			items: [
				expect.objectContaining({ id: media.id, name: "Example Recording" }),
			],
			total: 1,
		});

		const unauthenticated = await request(
			`/api/tenants/${tenantId}/source-media`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					name: "Unauthorized Recording",
					durationSeconds: 60,
					rightsConfirmed: true,
					contentType: "video/mp4",
				}),
			},
		);
		expect(unauthenticated.status).toBe(401);
		expect(await unauthenticated.json()).toEqual({
			error: { code: "unauthenticated" },
		});
		const count = await env.DB.prepare(
			"SELECT COUNT(*) AS count FROM source_media",
		).first<{ count: number }>();
		expect(count?.count).toBe(1);
	});
});
