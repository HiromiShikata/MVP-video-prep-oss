import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import { contentRoutes } from "./contentRoutes";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";

vi.setConfig({ testTimeout: 30_000 });

const isD1Database = (value: unknown): value is D1Database =>
	typeof value === "object" && value !== null;
const isR2Bucket = (value: unknown): value is R2Bucket =>
	typeof value === "object" && value !== null;
const isAi = (value: unknown): value is Ai =>
	typeof value === "object" && value !== null;
const toEnv = (env: Record<string, unknown>): Env => {
	if (!isD1Database(env.DB)) throw new Error("Missing DB binding");
	if (!isR2Bucket(env.MEDIA)) throw new Error("Missing MEDIA binding");
	if (!isAi(env.AI)) throw new Error("Missing AI binding");
	return { DB: env.DB, MEDIA: env.MEDIA, AI: env.AI };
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
	c.set(
		"actor",
		c.req.header("x-test-actor")
			? JSON.parse(c.req.header("x-test-actor") as string)
			: undefined,
	);
	await next();
});
app.route("/api/tenants/:tenantId", contentRoutes);
const actor = (
	operations: readonly ("view" | "create" | "edit" | "register" | "delete")[],
	tenantId = "tenant-a",
): PermissionActor => ({
	tenantId,
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "style_guide",
			operations,
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
		{
			roleKind: "custom",
			permissionCode: "media",
			operations,
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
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
	it("returns unauthenticated for every route without an actor", async () => {
		const paths = [
			"/api/tenants/tenant-a/style-guides",
			"/api/tenants/tenant-a/style-guides/guide-a",
			"/api/tenants/tenant-a/style-guides/guide-a/rules",
			"/api/tenants/tenant-a/style-guides/guide-a/reference-videos",
			"/api/tenants/tenant-a/source-media",
			"/api/tenants/tenant-a/source-media/media-a",
			"/api/tenants/tenant-a/source-media/media-a/upload-parts",
			"/api/tenants/tenant-a/source-media/media-a/upload-parts/1",
			"/api/tenants/tenant-a/source-media/media-a/upload-parts/complete",
		];
		const results = await Promise.all(
			paths.map(async (path) => (await request(path, {}, undefined)).status),
		);
		expect(results).toEqual(paths.map(() => 401));
	});
	it("creates and reads a style guide and rule", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const createResponse = await request(
				"/api/tenants/tenant-a/style-guides",
				{
					method: "POST",
					body: JSON.stringify({ name: "Example Guide" }),
					headers: { "content-type": "application/json" },
				},
				actor(["create", "view", "edit"]),
				env,
			);
			expect(createResponse.status).toBe(201);
			const guide = (await createResponse.json()) as { id: string };
			const ruleResponse = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
				{
					method: "POST",
					body: JSON.stringify({
						status: "draft",
						value: { itemCode: "duration", targetSeconds: 30 },
					}),
					headers: { "content-type": "application/json" },
				},
				actor(["edit", "view"]),
				env,
			);
			expect(ruleResponse.status).toBe(201);
			expect(
				await (
					await request(
						`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
						{},
						actor(["view"]),
						env,
					)
				).json(),
			).toHaveLength(1);
		} finally {
			await dispose();
		}
	});
	it("maps forbidden, cross-tenant, and missing rights to the specified responses", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			expect(
				(
					await request(
						"/api/tenants/tenant-a/style-guides",
						{},
						actor([]),
						env,
					)
				).status,
			).toBe(403);
			expect(
				(
					await request(
						"/api/tenants/tenant-b/style-guides/guide-a",
						{},
						actor(["view"], "tenant-b"),
						env,
					)
				).status,
			).toBe(404);
			const response = await request(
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
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ error: "rights_not_confirmed" });
		} finally {
			await dispose();
		}
	});
	it("registers multipart media, reads it from storage, and aborts it", async () => {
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
			const media = (await registered.json()) as {
				id: string;
				fileKey: string;
			};
			expect(
				(
					await request(
						`/api/tenants/tenant-a/source-media/${media.id}/upload-parts`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(201);
			const first = await request(
				`/api/tenants/tenant-a/source-media/${media.id}/upload-parts/1`,
				{
					method: "PUT",
					body: new Uint8Array([1, 2]),
					headers: { "content-type": "application/octet-stream" },
				},
				currentActor,
				env,
			);
			expect(first.status).toBe(200);
			expect(
				(
					await request(
						`/api/tenants/tenant-a/source-media/${media.id}/upload-parts/complete`,
						{ method: "POST" },
						currentActor,
						env,
					)
				).status,
			).toBe(200);
			const storedMedia = await env.MEDIA.get(media.fileKey);
			expect(
				Array.from(
					storedMedia ? new Uint8Array(await storedMedia.arrayBuffer()) : [],
				),
			).toEqual([1, 2]);
			const aborted = await request(
				`/api/tenants/tenant-a/source-media/${media.id}/upload-parts`,
				{ method: "DELETE" },
				currentActor,
				env,
			);
			expect(aborted.status).toBe(204);
			expect(
				(
					await request(
						`/api/tenants/tenant-a/source-media/${media.id}`,
						{},
						currentActor,
						env,
					)
				).status,
			).toBe(404);
		} finally {
			await dispose();
		}
	});
	it("registers and lists a reference video with exact stored bytes", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["create", "view", "edit", "register"]);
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
			const bytes = new Uint8Array([11, 22, 33, 44]);
			const form = new FormData();
			form.set(
				"file",
				new File([bytes], "reference.mp4", { type: "video/mp4" }),
			);
			form.set("durationSeconds", "42");
			const response = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{ method: "POST", body: form },
				currentActor,
				env,
			);
			expect(response.status).toBe(201);
			const video = (await response.json()) as {
				id: string;
				fileKey: string;
				durationSeconds: number;
			};
			expect(video.durationSeconds).toBe(42);
			expect(video.fileKey).toBe(
				`tenants/tenant-a/reference-videos/${video.id}`,
			);
			const storage = new R2FileStorage(env.MEDIA);
			expect(Array.from((await storage.get(video.fileKey)) ?? [])).toEqual(
				Array.from(bytes),
			);
			const listResponse = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{},
				actor(["view"]),
				env,
			);
			expect(listResponse.status).toBe(200);
			expect(await listResponse.json()).toEqual([video]);
		} finally {
			await dispose();
		}
	});
	it("rejects reference video access and registration by tenant and permission", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["create", "view", "edit", "register"]);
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
			const path = `/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`;
			const form = new FormData();
			form.set("file", new File([new Uint8Array([1, 2, 3])], "reference.mp4"));
			form.set("durationSeconds", "12");
			const forbidden = await request(
				path,
				{ method: "POST", body: form },
				actor(["view"]),
				env,
			);
			expect(forbidden.status).toBe(403);
			const emptyList = await request(path, {}, actor(["view"]), env);
			expect(emptyList.status).toBe(200);
			expect(await emptyList.json()).toEqual([]);
			const storageObjects = await env.MEDIA.list({
				prefix: "tenants/tenant-a/reference-videos/",
			});
			expect(storageObjects.objects).toHaveLength(0);
			const otherTenant = await request(
				`/api/tenants/tenant-b/style-guides/${guide.id}/reference-videos`,
				{},
				actor(["create", "view", "edit", "register"], "tenant-b"),
				env,
			);
			expect(otherTenant.status).toBe(404);
			const unauthenticatedForm = new FormData();
			unauthenticatedForm.set(
				"file",
				new File([new Uint8Array([4])], "reference.mp4"),
			);
			unauthenticatedForm.set("durationSeconds", "12");
			const unauthenticated = await request(
				path,
				{ method: "POST", body: unauthenticatedForm },
				undefined,
				env,
			);
			expect(unauthenticated.status).toBe(401);
		} finally {
			await dispose();
		}
	});
});
