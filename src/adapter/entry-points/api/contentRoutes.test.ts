import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { Hono } from "hono";
import { getPlatformProxy } from "wrangler";
import {
	applyMigrations,
	emptyLocalEnv,
} from "../../repository/d1/testDatabase";
import { createContentRoutes } from "./contentRoutes";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import { D1StyleGuideRepository } from "../../repository/d1/D1StyleGuideRepository";
import { D1TenantUserOrganizationRepository } from "../../repository/d1/D1TenantUserOrganizationRepository";
import type { Env } from "../../../worker/env";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type { ImageReader } from "../../../domain/usecase/adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import type { ClipObservation } from "../../../domain/entity/clipCandidateCheck";
import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";

type Platform = Awaited<ReturnType<typeof getPlatformProxy>>;
let platform: Platform | undefined;

beforeAll(async () => {
	platform = await getPlatformProxy({
		persist: false,
		remoteBindings: false,
	});
	await createSchema(
		(platform.env as Record<string, unknown>).DB as D1Database,
	);
});

afterAll(async () => {
	await platform?.dispose();
});

const platformEnv = async () => {
	if (platform === undefined) throw new Error("Platform was not started");
	const bindings = platform.env as Record<string, unknown>;
	await emptyLocalEnv(bindings);
	return { env: bindings, dispose: async () => undefined };
};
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
const createSchema = async (db: D1Database) => {
	await applyMigrations(db, [
		"0003_style_guides_and_source_media.sql",
		"0004_clips_transcripts_exports.sql",
		"0005_clip_check_runs.sql",
		"0006_clip_export_candidate_ids.sql",
		"0007_clip_export_creations.sql",
		"0008_clip_export_file_name.sql",
		"0009_style_guide_reference_video_file_name.sql",
		"0020_sign_in_attempts.sql",
		"0021_transcription_daily_usage.sql",
	]);
	await db
		.prepare(
			"ALTER TABLE style_guide_reference_videos ADD COLUMN file_name TEXT",
		)
		.run();
	await db.batch([
		db.prepare(
			"CREATE TABLE organizations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL)",
		),
		db.prepare(
			"CREATE TABLE tenant_users (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, status TEXT NOT NULL)",
		),
		db.prepare(
			"CREATE TABLE tenant_user_organizations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, tenant_user_id TEXT NOT NULL, organization_id TEXT NOT NULL)",
		),
	]);
};

const applyDatabaseSetup = async (db: D1Database) => {
	await db
		.prepare(
			"CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, source_media_retention_days INTEGER NOT NULL, created_at TEXT NOT NULL)",
		)
		.run();
	await db.batch([
		db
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
			),
	]);
};
const observations: ClipObservation = {
	durationSeconds: 30,
	subtitlePosition: "bottom",
	maxSubtitleCharsPerLine: null,
};
const segments: readonly TranscriptSegment[] = [
	{ startMs: 0, endMs: 1000, text: "Example subtitle" },
];
const aiCalls = { image: 0, transcription: 0 };
let aiFailure: ExternalServiceError | null = null;
const imageReader: ImageReader = {
	readSubtitlePosition: async () => ({ ok: true as const, value: null }),
	readObservation: async () => {
		aiCalls.image += 1;
		if (aiFailure) return { ok: false, error: aiFailure };
		return { ok: true, value: observations };
	},
};
const transcriptionService: TranscriptionService = {
	transcribe: async () => {
		aiCalls.transcription += 1;
		if (aiFailure) return { ok: false, error: aiFailure };
		return { ok: true, value: segments };
	},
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
app.route(
	"/api/tenants/:tenantId",
	createContentRoutes({ imageReader, transcriptionService }),
);
const noPortsApp = new Hono<{
	Bindings: Env;
	Variables: { actor: PermissionActor | undefined };
}>();
noPortsApp.use("/api/tenants/:tenantId/*", async (c, next) => {
	const value = c.req.header("x-test-actor");
	c.set("actor", value ? (JSON.parse(value) as PermissionActor) : undefined);
	await next();
});
noPortsApp.route(
	"/api/tenants/:tenantId",
	createContentRoutes({ imageReader: null, transcriptionService: null }),
);
const actor = (
	operations: readonly ("view" | "create" | "edit" | "register" | "delete")[],
	options: {
		tenantId?: string;
		tenantUserId?: string;
		visibleScope?: "tenant" | "own" | "organization";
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
const requestWithoutPorts = (
	path: string,
	init: RequestInit,
	currentActor: PermissionActor,
	env: Env,
) =>
	noPortsApp.request(
		path,
		{
			...init,
			headers: {
				...(init.headers ?? {}),
				"x-test-actor": JSON.stringify(currentActor),
			},
		},
		env,
	);

describe("contentRoutes", () => {
	beforeEach(() => {
		aiCalls.image = 0;
		aiCalls.transcription = 0;
		aiFailure = null;
	});
	it.each([
		{ name: "a chosen file name", fileName: "reference-example.mp4" },
		{ name: "an unknown legacy file name", fileName: null },
	])("returns $name in the reference video list", async ({ fileName }) => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["create", "view", "register"]);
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
					body: JSON.stringify({
						durationSeconds: 42,
						contentType: "video/mp4",
						fileName,
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			expect(register.status).toBe(201);
			const list = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{},
				currentActor,
				env,
			);
			expect(await list.json()).toMatchObject({
				items: [expect.objectContaining({ fileName })],
				total: 1,
			});
		} finally {
			await dispose();
		}
	});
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
		const { env: rawEnv, dispose } = await platformEnv();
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
	it("fails the list when a rules read fails", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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

			const findRulesFailure = vi
				.spyOn(D1StyleGuideRepository.prototype, "findRules")
				.mockRejectedValueOnce(new Error("rules repository failure"));
			try {
				const response = await request(
					"/api/tenants/tenant-a/style-guides",
					{},
					actor(["view"]),
					env,
				);
				expect(response.status).toBe(500);
				expect(response.status).not.toBe(200);
				findRulesFailure.mockRestore();
				const findByIdFailure = vi
					.spyOn(D1StyleGuideRepository.prototype, "findById")
					.mockResolvedValueOnce(null);
				const missingResponse = await request(
					"/api/tenants/tenant-a/style-guides",
					{},
					actor(["view"]),
					env,
				);
				expect(missingResponse.status).toBe(404);
				const missingBody = await missingResponse.json();
				expect(missingBody).toEqual({ error: { code: "not_found" } });
				expect(missingBody).not.toHaveProperty("items");
				findByIdFailure.mockRestore();
			} finally {
				vi.restoreAllMocks();
			}
		} finally {
			await dispose();
		}
	});
	it("uses error envelopes for forbidden, cross-tenant, and unconfirmed rights", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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
						contentType: "video/mp4",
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
		const { env: rawEnv, dispose } = await platformEnv();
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
						contentType: "video/mp4",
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
	it("covers reference video multipart upload, playback and ranges", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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
					body: JSON.stringify({
						durationSeconds: 42,
						contentType: "video/mp4",
					}),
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
		} finally {
			await dispose();
		}
	});

	it("covers own-scope reads and rejects suspended and unauthorized actors", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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
		const { env: rawEnv, dispose } = await platformEnv();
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
						contentType: "video/mp4",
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
	it("accepts the content type allow list and uses it for playback", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const currentActor = actor(["view", "register"]);
			for (const [contentType, bytes] of [
				["video/webm", [1, 2]] as const,
				["video/quicktime", [3, 4]] as const,
			]) {
				const registered = await request(
					"/api/tenants/tenant-a/source-media",
					{
						method: "POST",
						body: JSON.stringify({
							name: "Example Recording",
							durationSeconds: 10,
							rightsConfirmed: true,
							contentType,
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
					(
						await request(
							`${base}/upload-parts`,
							{ method: "POST" },
							currentActor,
							env,
						)
					).status,
				).toBe(201);
				expect(
					(
						await request(
							`${base}/upload-parts/1`,
							{
								method: "PUT",
								body: new Uint8Array(bytes),
								headers: { "content-type": "application/octet-stream" },
							},
							currentActor,
							env,
						)
					).status,
				).toBe(200);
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
				const playback = await request(
					`${base}/content`,
					{},
					currentActor,
					env,
				);
				expect(playback.status).toBe(200);
				expect(playback.headers.get("content-type")).toBe(contentType);
			}
			for (const contentType of [
				"video/mp4",
				"video/webm",
				"video/quicktime",
			] as const) {
				const response = await request(
					"/api/tenants/tenant-a/source-media",
					{
						method: "POST",
						body: JSON.stringify({
							name: "Example Recording",
							durationSeconds: 10,
							rightsConfirmed: true,
							contentType,
						}),
						headers: { "content-type": "application/json" },
					},
					currentActor,
					env,
				);
				expect(response.status).toBe(201);
			}
			for (const body of [
				{
					name: "Example Recording",
					durationSeconds: 10,
					rightsConfirmed: true,
					contentType: "image/png",
				},
				{
					name: "Example Recording",
					durationSeconds: 10,
					rightsConfirmed: true,
				},
			]) {
				const response = await request(
					"/api/tenants/tenant-a/source-media",
					{
						method: "POST",
						body: JSON.stringify(body),
						headers: { "content-type": "application/json" },
					},
					currentActor,
					env,
				);
				expect(response.status).toBe(400);
				expect(
					((await response.json()) as { error: { code: string } }).error.code,
				).toBe("invalid_input");
			}
		} finally {
			await dispose();
		}
	});
	it("guards draft analysis, records AI calls, and is idempotent", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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
			await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
				{
					method: "POST",
					body: JSON.stringify({
						status: "confirmed",
						value: { itemCode: "duration", targetSeconds: 10 },
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			const videoResponse = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{
					method: "POST",
					body: JSON.stringify({
						durationSeconds: 30,
						contentType: "video/mp4",
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			const video = (await videoResponse.json()) as { id: string };
			const base = `/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos/${video.id}`;
			await request(
				`${base}/upload-parts`,
				{ method: "POST" },
				currentActor,
				env,
			);
			const incomplete = await request(
				`${base}/draft-rules`,
				{ method: "POST" },
				currentActor,
				env,
			);
			expect(incomplete.status).toBe(409);
			expect(aiCalls.transcription).toBe(0);
			expect(aiCalls.image).toBe(0);
			await request(
				`${base}/upload-parts/1`,
				{
					method: "PUT",
					body: new Uint8Array([1]),
					headers: { "content-type": "application/octet-stream" },
				},
				currentActor,
				env,
			);
			await request(
				`${base}/upload-parts/complete`,
				{ method: "POST" },
				currentActor,
				env,
			);
			const first = await request(
				`${base}/draft-rules`,
				{ method: "POST" },
				currentActor,
				env,
			);
			expect(first.status).toBe(200);
			expect(await first.json()).toMatchObject({
				total: 3,
				items: expect.any(Array),
			});
			const second = await request(
				`${base}/draft-rules`,
				{ method: "POST" },
				currentActor,
				env,
			);
			expect(second.status).toBe(200);
			expect(await second.json()).toMatchObject({ total: 3 });
			expect(aiCalls.transcription).toBe(2);
			expect(aiCalls.image).toBe(2);
			const otherTenant = await request(
				`/api/tenants/tenant-b/style-guides/${guide.id}/reference-videos/${video.id}/draft-rules`,
				{ method: "POST" },
				actor(["edit"]),
				env,
			);
			expect(otherTenant.status).toBe(404);
			aiFailure = { reason: "service_failed" };
			const failed = await request(
				`${base}/draft-rules`,
				{ method: "POST" },
				currentActor,
				env,
			);
			expect(failed.status).toBe(502);
			expect(
				((await failed.json()) as { error: { code: string } }).error.code,
			).toBe("service_failed");
			const noPermission = await request(
				`${base}/draft-rules`,
				{ method: "POST" },
				actor(["view"]),
				env,
			);
			expect(noPermission.status).toBe(403);
		} finally {
			await dispose();
		}
	});
	it("returns service_failed without calling AI when ports are absent", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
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
			const videoResponse = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{
					method: "POST",
					body: JSON.stringify({
						durationSeconds: 30,
						contentType: "video/mp4",
					}),
					headers: { "content-type": "application/json" },
				},
				currentActor,
				env,
			);
			const video = (await videoResponse.json()) as { id: string };
			const response = await requestWithoutPorts(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos/${video.id}/draft-rules`,
				{ method: "POST" },
				currentActor,
				env,
			);
			expect(response.status).toBe(502);
			expect(
				((await response.json()) as { error: { code: string } }).error.code,
			).toBe("service_failed");
			expect(aiCalls.transcription).toBe(0);
			expect(aiCalls.image).toBe(0);
		} finally {
			await dispose();
		}
	});
	it("keeps list visibility identical to item visibility for every content list", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			const tenantActor = actor([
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
				tenantActor,
				env,
			);
			const guide = (await guideResponse.json()) as { id: string };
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
				tenantActor,
				env,
			);
			expect(ruleResponse.status).toBe(201);
			const referenceResponse = await request(
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				{
					method: "POST",
					body: JSON.stringify({
						durationSeconds: 30,
						contentType: "video/mp4",
					}),
					headers: { "content-type": "application/json" },
				},
				tenantActor,
				env,
			);
			expect(referenceResponse.status).toBe(201);
			const sourceMediaResponse = await request(
				"/api/tenants/tenant-a/source-media",
				{
					method: "POST",
					body: JSON.stringify({
						name: "Example Recording",
						durationSeconds: 30,
						rightsConfirmed: true,
						contentType: "video/mp4",
					}),
					headers: { "content-type": "application/json" },
				},
				tenantActor,
				env,
			);
			expect(sourceMediaResponse.status).toBe(201);
			const sourceMedia = (await sourceMediaResponse.json()) as { id: string };

			const tenantListPaths = [
				`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
				`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
			];
			for (const path of tenantListPaths) {
				const response = await request(path, {}, tenantActor, env);
				expect(response.status).toBe(200);
				expect((await response.json()) as { total: number }).toMatchObject({
					total: 1,
				});
			}
			const organizationActor = actor(["view"], {
				visibleScope: "organization",
			});
			organizationActor.grants = organizationActor.grants.map((grant) => ({
				...grant,
				roleOrganizationIds: ["organization-a"],
			}));
			for (const path of [
				"/api/tenants/tenant-a/style-guides",
				"/api/tenants/tenant-a/source-media",
			]) {
				const response = await request(path, {}, organizationActor, env);
				expect(response.status).toBe(200);
				expect((await response.json()) as { total: number }).toMatchObject({
					total: 0,
				});
			}
			const deniedListActors = [
				actor([], { tenantUserId: "user-b" }),
				actor(["view"], { tenantUserId: "user-b", visibleScope: "own" }),
				actor(["view"], { tenantUserStatus: "suspended" }),
			];
			for (const deniedActor of deniedListActors) {
				for (const path of [
					`/api/tenants/tenant-a/style-guides/${guide.id}/rules`,
					`/api/tenants/tenant-a/style-guides/${guide.id}/reference-videos`,
				]) {
					const response = await request(path, {}, deniedActor, env);
					expect(response.status).toBe(403);
					expect(await response.json()).toEqual({
						error: { code: "forbidden" },
					});
				}
			}
			for (const path of [
				`/api/tenants/tenant-a/style-guides/${guide.id}`,
				`/api/tenants/tenant-a/source-media/${sourceMedia.id}`,
			]) {
				expect((await request(path, {}, organizationActor, env)).status).toBe(
					403,
				);
			}

			const ownActor = actor(["view"], {
				tenantUserId: "user-b",
				visibleScope: "own",
			});
			for (const path of [
				"/api/tenants/tenant-a/style-guides",
				"/api/tenants/tenant-a/source-media",
			]) {
				const response = await request(path, {}, ownActor, env);
				expect(response.status).toBe(200);
				expect((await response.json()) as { total: number }).toMatchObject({
					total: 0,
				});
			}
			const tenantAndOwnActor = actor(["view"], { visibleScope: "tenant" });
			tenantAndOwnActor.grants = [
				...tenantAndOwnActor.grants,
				{
					roleKind: "custom",
					permissionCode: "style_guide",
					operations: ["view"],
					visibleScope: "own",
					roleOrganizationIds: [],
				},
			];
			for (const path of [
				"/api/tenants/tenant-a/style-guides",
				"/api/tenants/tenant-a/source-media",
			]) {
				const response = await request(path, {}, tenantAndOwnActor, env);
				expect(response.status).toBe(200);
				expect((await response.json()) as { total: number }).toMatchObject({
					total: 1,
				});
			}
			expect(
				(
					await request(
						`/api/tenants/tenant-a/style-guides/${guide.id}`,
						{},
						tenantAndOwnActor,
						env,
					)
				).status,
			).toBe(200);
		} finally {
			await dispose();
		}
	});
	it("scopes style guides by the creator membership for item and mixed-list reads", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			await env.DB.batch([
				env.DB.prepare(
					"INSERT INTO organizations (id, tenant_id, name, status) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
				).bind(
					"organization-in",
					"tenant-a",
					"Example Inside",
					"active",
					"organization-out",
					"tenant-a",
					"Example Outside",
					"active",
				),
				env.DB.prepare(
					"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
				).bind(
					"creator-in",
					"tenant-a",
					"user-in",
					"active",
					"creator-out",
					"tenant-a",
					"user-out",
					"active",
				),
			]);
			const memberships = new D1TenantUserOrganizationRepository(env.DB);
			await memberships.save({
				id: "membership-in",
				tenantId: "tenant-a",
				tenantUserId: "creator-in",
				organizationId: "organization-in",
			});
			await memberships.save({
				id: "membership-out",
				tenantId: "tenant-a",
				tenantUserId: "creator-out",
				organizationId: "organization-out",
			});
			const creator = actor(["create", "view", "edit"], {
				tenantUserId: "creator-in",
			});
			const insideResponse = await request(
				"/api/tenants/tenant-a/style-guides",
				{
					method: "POST",
					body: JSON.stringify({ name: "Example Inside Guide" }),
					headers: { "content-type": "application/json" },
				},
				creator,
				env,
			);
			const insideGuide = (await insideResponse.json()) as { id: string };
			const outsideResponse = await request(
				"/api/tenants/tenant-a/style-guides",
				{
					method: "POST",
					body: JSON.stringify({ name: "Example Outside Guide" }),
					headers: { "content-type": "application/json" },
				},
				actor(["create", "view", "edit"], { tenantUserId: "creator-out" }),
				env,
			);
			const outsideGuide = (await outsideResponse.json()) as { id: string };
			const organizationActor = actor(["view"], {
				visibleScope: "organization",
			});
			organizationActor.grants = organizationActor.grants.map((grant) => ({
				...grant,
				roleOrganizationIds: ["organization-in"],
			}));

			expect(
				(
					await request(
						`/api/tenants/tenant-a/style-guides/${insideGuide.id}`,
						{},
						organizationActor,
						env,
					)
				).status,
			).toBe(200);
			expect(
				(
					await request(
						`/api/tenants/tenant-a/style-guides/${outsideGuide.id}`,
						{},
						organizationActor,
						env,
					)
				).status,
			).toBe(403);
			const list = await request(
				"/api/tenants/tenant-a/style-guides",
				{},
				organizationActor,
				env,
			);
			expect(list.status).toBe(200);
			expect(await list.json()).toMatchObject({
				total: 1,
				items: [expect.objectContaining({ id: insideGuide.id })],
			});
		} finally {
			await dispose();
		}
	});
	it("scopes source media by the registrant membership for item and mixed-list reads", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			await applyDatabaseSetup(env.DB);
			await env.DB.batch([
				env.DB.prepare(
					"INSERT INTO organizations (id, tenant_id, name, status) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
				).bind(
					"organization-in",
					"tenant-a",
					"Example Inside",
					"active",
					"organization-out",
					"tenant-a",
					"Example Outside",
					"active",
				),
				env.DB.prepare(
					"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
				).bind(
					"registrant-in",
					"tenant-a",
					"user-in",
					"active",
					"registrant-out",
					"tenant-a",
					"user-out",
					"active",
				),
			]);
			const memberships = new D1TenantUserOrganizationRepository(env.DB);
			await memberships.save({
				id: "membership-in",
				tenantId: "tenant-a",
				tenantUserId: "registrant-in",
				organizationId: "organization-in",
			});
			await memberships.save({
				id: "membership-out",
				tenantId: "tenant-a",
				tenantUserId: "registrant-out",
				organizationId: "organization-out",
			});
			const register = async (tenantUserId: string, name: string) => {
				const response = await request(
					"/api/tenants/tenant-a/source-media",
					{
						method: "POST",
						body: JSON.stringify({
							name,
							durationSeconds: 30,
							rightsConfirmed: true,
							contentType: "video/mp4",
						}),
						headers: { "content-type": "application/json" },
					},
					actor(["register"], { tenantUserId }),
					env,
				);
				return (await response.json()) as { id: string };
			};
			const insideMedia = await register(
				"registrant-in",
				"Example Inside Media",
			);
			const outsideMedia = await register(
				"registrant-out",
				"Example Outside Media",
			);
			const organizationActor = actor(["view"], {
				visibleScope: "organization",
			});
			organizationActor.grants = organizationActor.grants.map((grant) => ({
				...grant,
				roleOrganizationIds: ["organization-in"],
			}));

			expect(
				(
					await request(
						`/api/tenants/tenant-a/source-media/${insideMedia.id}`,
						{},
						organizationActor,
						env,
					)
				).status,
			).toBe(200);
			expect(
				(
					await request(
						`/api/tenants/tenant-a/source-media/${outsideMedia.id}`,
						{},
						organizationActor,
						env,
					)
				).status,
			).toBe(403);
			const list = await request(
				"/api/tenants/tenant-a/source-media",
				{},
				organizationActor,
				env,
			);
			expect(list.status).toBe(200);
			expect(await list.json()).toMatchObject({
				total: 1,
				items: [expect.objectContaining({ id: insideMedia.id })],
			});
		} finally {
			await dispose();
		}
	});
	it("covers reference video multipart playback, ranges, and own scope", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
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
					body: JSON.stringify({
						durationSeconds: 42,
						contentType: "video/mp4",
					}),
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
});

describe("contentRoutes upload part limits", () => {
	const MiB = 1024 * 1024;
	const sourceMediaPart = (partNumber: string) =>
		`/api/tenants/tenant-a/source-media/media-a/upload-parts/${partNumber}`;
	const referenceVideoPart = (partNumber: string) =>
		"/api/tenants/tenant-a/style-guides/guide-a/reference-videos/video-a/upload-parts/" +
		partNumber;

	it.each([
		{
			name: "a source media part above 10000",
			path: sourceMediaPart("10001"),
			body: new Uint8Array([1]),
			code: "part_number_out_of_range",
		},
		{
			name: "a reference video part above 10000",
			path: referenceVideoPart("10001"),
			body: new Uint8Array([1]),
			code: "part_number_out_of_range",
		},
		{
			name: "a source media part over the 8 MiB part size",
			path: sourceMediaPart("1"),
			body: new Uint8Array(8 * MiB + 1),
			code: "part_too_large",
		},
		{
			name: "a reference video part over the 8 MiB part size",
			path: referenceVideoPart("1"),
			body: new Uint8Array(8 * MiB + 1),
			code: "part_too_large",
		},
	])("answers 413 $code for $name", async ({ path, body, code }) => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			const response = await request(
				path,
				{ method: "PUT", body },
				actor(["register"]),
				env,
			);
			expect(response.status).toBe(413);
			expect(await response.json()).toEqual({ error: { code } });
		} finally {
			await dispose();
		}
	});
});
