import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import { contentRoutes } from "./contentRoutes";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";

vi.setConfig({ testTimeout: 30_000 });
const toEnv = (env: Record<string, unknown>): Env => {
	if (typeof env.DB !== "object" || env.DB === null)
		throw new Error("Missing DB binding");
	if (typeof env.MEDIA !== "object" || env.MEDIA === null)
		throw new Error("Missing MEDIA binding");
	if (typeof env.AI !== "object" || env.AI === null)
		throw new Error("Missing AI binding");
	return {
		DB: env.DB as D1Database,
		MEDIA: env.MEDIA as R2Bucket,
		AI: env.AI as Ai,
	};
};
const applyDatabaseSetup = async (db: D1Database) => {
	const migration = readFileSync(
		new URL(
			"../../../../migrations/0003_style_guides_and_source_media.sql",
			import.meta.url,
		),
		"utf8",
	);
	for (const statement of migration
		.split(";")
		.map((value) => value.trim())
		.filter(Boolean))
		await db.prepare(statement).run();
	await db
		.prepare(
			"CREATE TABLE tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, source_media_retention_days INTEGER NOT NULL, created_at TEXT NOT NULL)",
		)
		.run();
	await db
		.prepare(
			"INSERT INTO tenants (id, name, status, source_media_retention_days, created_at) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)",
		)
		.bind(
			"tenant-a",
			"Example Tenant A",
			"active",
			30,
			"2026-01-01T00:00:00Z",
			"tenant-b",
			"Example Tenant B",
			"active",
			30,
			"2026-01-01T00:00:00Z",
		)
		.run();
};
const app = new Hono<{
	Bindings: Env;
	Variables: { actor: PermissionActor | undefined };
}>();
app.use("/api/tenants/:tenantId/*", async (c, next) => {
	const value = c.req.header("x-test-actor");
	c.set("actor", value ? (JSON.parse(value) as PermissionActor) : undefined);
	await next();
});
app.route("/api/tenants/:tenantId", contentRoutes);
const actor = (
	operations: readonly ("view" | "create" | "edit" | "register" | "delete")[],
	options: {
		tenantId?: string;
		tenantUserId?: string;
		visibleScope?: "tenant" | "own";
		isSuperAdmin?: boolean;
		tenantUserStatus?: "active" | "suspended";
	} = {},
): PermissionActor => ({
	isSuperAdmin: options.isSuperAdmin ?? false,
	tenantId: options.tenantId ?? "tenant-a",
	tenantUserId: options.tenantUserId ?? "user-a",
	tenantUserStatus: options.tenantUserStatus ?? "active",
	grants: ["style_guide", "media"].map((permissionCode) => ({
		roleKind: "custom" as const,
		permissionCode: permissionCode as "style_guide" | "media",
		operations,
		visibleScope: options.visibleScope ?? "tenant",
		roleOrganizationIds: [],
	})),
});
const request = (
	path: string,
	init: RequestInit = {},
	currentActor: PermissionActor | undefined,
	env?: Env,
) =>
	app.request(
		path,
		{
			...init,
			headers: {
				...(init.headers ?? {}),
				...(currentActor
					? { "x-test-actor": JSON.stringify(currentActor) }
					: {}),
			},
		},
		env,
	);

describe("contentRoutes", () => {
	it("returns the error envelope for every route without an actor", async () => {
		const paths = [
			"/api/tenants/tenant-a/style-guides",
			"/api/tenants/tenant-a/style-guides/guide-a/rules",
			"/api/tenants/tenant-a/style-guides/guide-a/reference-videos/video-a/content",
			"/api/tenants/tenant-a/source-media",
			"/api/tenants/tenant-a/source-media/media-a/content",
			"/api/tenants/tenant-a/source-media/media-a/upload-parts",
		];
		for (const path of paths) {
			const response = await request(path, {}, undefined);
			expect(response.status).toBe(401);
			expect(await response.json()).toEqual({
				error: { code: "unauthenticated" },
			});
		}
	});
	it("returns list envelopes and style guide state transitions", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["create", "view", "edit"]);
			const created = await request(
				"/api/tenants/tenant-a/style-guides",
				{
					method: "POST",
					body: JSON.stringify({ name: "Example Guide" }),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			expect(created.status).toBe(201);
			const guide = (await created.json()) as { id: string };
			const first = await request(
				"/api/tenants/tenant-a/style-guides",
				{},
				actor(["view"]),
				env,
			);
			expect(await first.json()).toEqual({
				items: [
					expect.objectContaining({
						id: guide.id,
						ruleCount: 0,
						draftRuleCount: 0,
						state: "draft",
						createdByTenantUserId: "user-a",
					}),
				],
				total: 1,
			});
			const rule = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
				{
					method: "POST",
					body: JSON.stringify({
						status: "confirmed",
						value: { itemCode: "duration", targetSeconds: 30 },
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			expect(rule.status).toBe(201);
			const second = await request(
				"/api/tenants/tenant-a/style-guides",
				{},
				actor(["view"]),
				env,
			);
			expect(await second.json()).toEqual({
				items: [
					expect.objectContaining({
						ruleCount: 1,
						draftRuleCount: 0,
						state: "confirmed",
					}),
				],
				total: 1,
			});
		} finally {
			await dispose();
		}
	});
	it("uses error envelopes for forbidden, cross-tenant, and unconfirmed rights", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const forbidden = await request(
				"/api/tenants/tenant-a/style-guides",
				{},
				actor([]),
				env,
			);
			expect(forbidden.status).toBe(403);
			expect(await forbidden.json()).toEqual({ error: { code: "forbidden" } });
			const crossTenant = await request(
				"/api/tenants/tenant-b/style-guides/guide-a",
				{},
				actor(["view"], { tenantId: "tenant-b" }),
				env,
			);
			expect(crossTenant.status).toBe(404);
			expect(await crossTenant.json()).toEqual({
				error: { code: "not_found" },
			});
			const noRights = await request(
				"/api/tenants/tenant-a/source-media",
				{
					method: "POST",
					body: JSON.stringify({
						name: "Example Recording",
						durationSeconds: 10,
					}),
					headers: { "content-type": "application/json" },
				},
				actor(["register"]),
				env,
			);
			expect(noRights.status).toBe(400);
			expect(await noRights.json()).toEqual({
				error: { code: "rights_not_confirmed" },
			});
			expect(
				(
					await env.DB.prepare(
						"SELECT COUNT(*) AS count FROM source_media",
					).first<{ count: number }>()
				)?.count,
			).toBe(0);
			expect(
				(await env.MEDIA.list({ prefix: "tenants/tenant-a/source-media/" }))
					.objects,
			).toHaveLength(0);
		} finally {
			await dispose();
		}
	});
	it("returns 500 and stores nothing when tenant lookup fails", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			// Dropping the real local D1 tenants table makes the repository lookup throw.
			await env.DB.prepare("DROP TABLE tenants").run();
			const response = await request(
				"/api/tenants/tenant-a/source-media",
				{
					method: "POST",
					body: JSON.stringify({
						name: "Example Recording",
						durationSeconds: 10,
						rightsConfirmed: true,
					}),
					headers: { "content-type": "application/json" },
				},
				actor(["register"]),
				env,
			);

			expect(response.status).toBe(500);
			const responseBody = await response.text();
			expect(responseBody).not.toContain("sourceMediaRetentionDays");
			expect(responseBody).not.toContain('"30"');
			expect(
				(
					await env.DB.prepare(
						"SELECT COUNT(*) AS count FROM source_media",
					).first<{ count: number }>()
				)?.count,
			).toBe(0);
			expect(
				(await env.MEDIA.list({ prefix: "tenants/tenant-a/source-media/" }))
					.objects,
			).toHaveLength(0);
		} finally {
			await dispose();
		}
	});
	it("covers reference video multipart playback, ranges, and own scope", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor([
				"create",
				"view",
				"edit",
				"register",
				"delete",
			]);
			const guideResponse = await request(
				"/api/tenants/tenant-a/style-guides",
				{
					method: "POST",
					body: JSON.stringify({ name: "Example Guide" }),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			const guide = (await guideResponse.json()) as { id: string };
			const register = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{
					method: "POST",
					body: JSON.stringify({ durationSeconds: 42 }),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			expect(register.status).toBe(201);
			const video = (await register.json()) as { id: string; fileKey: string };
			const base = `/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos/${video.id}`;
			expect(
				(await request(`${base}/content`, {}, currentActor, env)).status,
			).toBe(404);
			expect(
				(
					await request(
						`${base}/upload-parts`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(201);
			const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6]);
			const part = await request(
				`${base}/upload-parts/1`,
				{
					method: "PUT",
					body: bytes,
					headers: { "content-type": "application/octet-stream" },
				},
				currentActor,
				env,
			);
			expect(part.status).toBe(200);
			expect(
				(
					await request(
						`${base}/upload-parts/complete`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(200);
			for (const [range, expected] of [
				["bytes=2-5", [2, 3, 4, 5]],
				["bytes=-3", [4, 5, 6]],
				["bytes=4-", [4, 5, 6]],
			] as const) {
				const response = await request(
					`${base}/content`,
					{ headers: { range } },
					currentActor,
					env,
				);
				expect(response.status).toBe(206);
				expect(response.headers.get("cache-control")).toBe("private, no-store");
				expect(response.headers.get("accept-ranges")).toBe("bytes");
				expect(response.headers.get("content-type")).toBe("video/mp4");
				expect(
					Array.from(new Uint8Array(await response.arrayBuffer())),
				).toEqual(expected);
			}
			for (const range of ["bytes=999-", "bytes=5-2", "bytes=1-2,4-5"]) {
				const response = await request(
					`${base}/content`,
					{ headers: { range } },
					currentActor,
					env,
				);
				expect(response.status).toBe(416);
				expect(await response.json()).toEqual({
					error: { code: "range_not_satisfiable" },
				});
			}
			expect(
				Array.from(
					(await new R2FileStorage(env.MEDIA).get(video.fileKey)) ?? [],
				),
			).toEqual(Array.from(bytes));
			const aborted = await request(
				`${base}/upload-parts`,
				{ method: "DELETE" },
				currentActor,
				env,
			);
			expect(aborted.status).toBe(204);
			expect(
				(
					await request(
						`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos/${video.id}`,
						{},
						currentActor,
						env,
					)
				).status,
			).toBe(404);
			const member = actor(["view"], {
				tenantUserId: "user-b",
				visibleScope: "own",
			});
			const list = await request(
				"/api/tenants/tenant-a/style-guides",
				{},
				member,
				env,
			);
			expect(
				(await list.json()) as { items: unknown[]; total: number },
			).toEqual({
				items: [],
				total: 0,
			});
			expect(
				(
					await request(
						`/api/tenants/tenant-a/style-guides/${guide.id}`,
						{},
						member,
						env,
					)
				).status,
			).toBe(403);
			expect(
				(
					await request(
						"/api/tenants/tenant-a/style-guides",
						{},
						actor(["view"], { tenantUserStatus: "suspended" }),
						env,
					)
				).status,
			).toBe(403);
			expect(
				(
					await request(
						"/api/tenants/tenant-a/style-guides",
						{},
						actor([], { isSuperAdmin: true }),
						env,
					)
				).status,
			).toBe(200);
		} finally {
			await dispose();
		}
	});
	it("streams completed source media with full-response headers", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["view", "register", "delete"]);
			const registered = await request(
				"/api/tenants/tenant-a/source-media",
				{
					method: "POST",
					body: JSON.stringify({
						name: "Example Recording",
						durationSeconds: 10,
						rightsConfirmed: true,
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			expect(registered.status).toBe(201);
			const media = (await registered.json()) as { id: string };
			const base = `/api/tenants/tenant-a/source-media/${media.id}`;
			expect(
				(await request(`${base}/content`, {}, currentActor, env)).status,
			).toBe(404);
			expect(
				(
					await request(
						`${base}/upload-parts`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(201);
			const bytes = new Uint8Array([9, 8, 7, 6, 5, 4]);
			const part = await request(
				`${base}/upload-parts/1`,
				{
					method: "PUT",
					body: bytes,
					headers: { "content-type": "application/octet-stream" },
				},
				currentActor,
				env,
			);
			expect(part.status).toBe(200);
			expect(
				(
					await request(
						`${base}/upload-parts/complete`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(200);
			const full = await request(`${base}/content`, {}, currentActor, env);
			expect(full.status).toBe(200);
			expect(full.headers.get("content-length")).toBe(String(bytes.length));
			expect(full.headers.get("cache-control")).toBe("private, no-store");
			expect(full.headers.get("accept-ranges")).toBe("bytes");
			expect(full.headers.get("content-type")).toBe("video/mp4");
			expect(Array.from(new Uint8Array(await full.arrayBuffer()))).toEqual(
				Array.from(bytes),
			);
		} finally {
			await dispose();
		}
	});
});
