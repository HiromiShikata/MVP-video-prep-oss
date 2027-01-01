import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
const persistDirectory = mkdtempSync(join(tmpdir(), "stylecut-clip-worker-"));

let env: Env;
let disposePlatform: (() => Promise<void>) | undefined;

const wavBytes = (): Uint8Array => {
	const bytes = new Uint8Array(64);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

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

describe("worker clip route flow", () => {
	it("reaches the clip routes through the worker with a session cookie", async () => {
		const session = await request("/api/session", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password }),
		});
		expect([200, 201]).toContain(session.status);
		const cookie = cookieFrom(session);

		const mediaResponse = await request(
			`/api/tenants/${tenantId}/source-media`,
			{
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					name: "Example Recording",
					durationSeconds: 60,
					rightsConfirmed: true,
					contentType: "video/mp4",
				}),
			},
			cookie,
		);
		expect(mediaResponse.status).toBe(201);
		const media = (await mediaResponse.json()) as { id: string };

		const chunkResponse = await request(
			`/api/tenants/${tenantId}/source-media/${media.id}/audio-chunks/0?startMs=0&durationMs=60000`,
			{
				method: "POST",
				headers: { "content-type": "audio/wav" },
				body: wavBytes(),
			},
			cookie,
		);
		expect(chunkResponse.status).toBe(201);
		expect(await chunkResponse.json()).toEqual({ chunkIndex: 0 });

		const dashboardResponse = await request(
			`/api/tenants/${tenantId}/dashboard`,
			{},
			cookie,
		);
		expect(dashboardResponse.status).toBe(200);
		expect(await dashboardResponse.json()).toEqual({
			proposedClipCandidateCount: expect.any(Number),
			fixCheckCount: expect.any(Number),
			failedSourceMediaCount: expect.any(Number),
			failedExportCount: expect.any(Number),
		});

		const unauthenticated = await request(`/api/tenants/${tenantId}/dashboard`);
		expect(unauthenticated.status).toBe(401);
	});

	it("answers an unknown clip path under a tenant with the JSON error envelope", async () => {
		const session = await request("/api/session", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ email, password }),
		});
		const response = await request(
			`/api/tenants/${tenantId}/does-not-exist`,
			{},
			cookieFrom(session),
		);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: { code: "not_found" } });
	});
});
