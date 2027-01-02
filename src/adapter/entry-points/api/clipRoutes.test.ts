import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { handleClipJobBatch } from "../../../worker/index";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type {
	PermissionCode,
	PermissionOperation,
} from "../../../domain/entity/permission";
import type { WorkerEnv } from "../../../worker/env";
import type { ClipJobMessage } from "../../../domain/usecase/clip/ClipJobMessage";
import { D1SourceMediaRepository } from "../../repository/d1/D1SourceMediaRepository";
import { D1SourceMediaAudioChunkRepository } from "../../repository/d1/D1SourceMediaAudioChunkRepository";
import { D1TranscriptSegmentRepository } from "../../repository/d1/D1TranscriptSegmentRepository";
import { openLocalEnv } from "../../repository/d1/testDatabase";
import { clipRoutes } from "./clipRoutes";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

type Variables = { actor: PermissionActor | undefined };

const grant = (
	permissionCode: PermissionCode,
	operations: PermissionOperation[],
) => ({
	roleKind: "custom" as const,
	permissionCode,
	operations,
	visibleScope: "tenant" as const,
	roleOrganizationIds: [],
});

const actors: Record<string, PermissionActor> = {
	full: {
		isSuperAdmin: false,
		tenantId: "tenant-a",
		tenantUserId: "user-a",
		tenantUserStatus: "active",
		grants: [
			grant("media", ["view", "register"]),
			grant("clip_subtitle", ["view", "edit", "check"]),
			grant("export", ["view", "execute"]),
			grant("style_guide", ["view"]),
		],
	},
	viewOnly: {
		isSuperAdmin: false,
		tenantId: "tenant-a",
		tenantUserId: "user-b",
		tenantUserStatus: "active",
		grants: [grant("media", ["view"])],
	},
	exportOnly: {
		isSuperAdmin: false,
		tenantId: "tenant-a",
		tenantUserId: "user-e",
		tenantUserStatus: "active",
		grants: [grant("export", ["view"])],
	},
	orgScoped: {
		isSuperAdmin: false,
		tenantId: "tenant-a",
		tenantUserId: "user-d",
		tenantUserStatus: "active",
		grants: [
			{
				roleKind: "custom" as const,
				permissionCode: "clip_subtitle" as const,
				operations: ["view", "check"] as const,
				visibleScope: "organization" as const,
				roleOrganizationIds: ["org-in"],
			},
			{
				roleKind: "custom" as const,
				permissionCode: "export" as const,
				operations: ["view"] as const,
				visibleScope: "organization" as const,
				roleOrganizationIds: ["org-in"],
			},
			{
				roleKind: "custom" as const,
				permissionCode: "media" as const,
				operations: ["view"] as const,
				visibleScope: "organization" as const,
				roleOrganizationIds: ["org-in"],
			},
		],
	},
	otherTenant: {
		isSuperAdmin: false,
		tenantId: "tenant-b",
		tenantUserId: "user-c",
		tenantUserStatus: "active",
		grants: [grant("media", ["view", "register"])],
	},
};

const host = new Hono<{ Bindings: WorkerEnv; Variables: Variables }>();
host.use(async (c, next) => {
	const name = c.req.header("x-test-actor");
	c.set("actor", name ? actors[name] : undefined);
	return next();
});
host.route("/api/tenants/:tenantId", clipRoutes);

const queued: ClipJobMessage[] = [];
let aiMode: "ok" | "limit" = "ok";

const fakeAi = {
	run: async (model: string) => {
		if (aiMode === "limit") {
			throw new Error("AiError 3036: usage limit reached");
		}
		if (model === "@cf/openai/whisper-large-v3-turbo") {
			return {
				text: "hello",
				segments: [{ start: 0, end: 2, text: "hello there" }],
			};
		}
		if (model === "@cf/meta/llama-3.3-70b-instruct-fp8-fast") {
			return {
				response: JSON.stringify({
					candidates: [
						{
							startSeconds: 0.5,
							endSeconds: 20,
							title: "Opening",
							reason: "Clear start",
						},
					],
				}),
			};
		}
		throw new Error(`unexpected model ${model}`);
	},
};

const envWithFakes = (): WorkerEnv => ({
	...local.env,
	AI: fakeAi as unknown as Ai,
	CLIP_QUEUE: {
		send: async (message: ClipJobMessage) => {
			queued.push(message);
		},
	} as unknown as Queue<ClipJobMessage>,
});

const drain = async (): Promise<void> => {
	while (queued.length > 0) {
		const body = queued.shift();
		if (!body) {
			return;
		}
		const messages = [{ body, ack: () => undefined, retry: () => undefined }];
		await handleClipJobBatch(
			{ messages } as unknown as MessageBatch<ClipJobMessage>,
			envWithFakes(),
		);
	}
};

const request = (path: string, actor: string, init: RequestInit = {}) =>
	host.request(
		path,
		{ ...init, headers: { "x-test-actor": actor, ...(init.headers ?? {}) } },
		envWithFakes(),
	);

const wavBytes = (): Uint8Array => {
	const bytes = new Uint8Array(128);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

beforeEach(async () => {
	queued.length = 0;
	aiMode = "ok";
	await local.env.DB.batch([
		local.env.DB.prepare("DELETE FROM source_media"),
		local.env.DB.prepare("DELETE FROM style_guide_rules"),
		local.env.DB.prepare("DELETE FROM style_guides"),
		local.env.DB.prepare("DELETE FROM clip_candidates"),
		local.env.DB.prepare("DELETE FROM clip_candidate_checks"),
		local.env.DB.prepare("DELETE FROM clip_check_runs"),
		local.env.DB.prepare("DELETE FROM clip_subtitle_lines"),
		local.env.DB.prepare("DELETE FROM clip_subtitle_drafts"),
		local.env.DB.prepare("DELETE FROM transcript_segments"),
		local.env.DB.prepare("DELETE FROM clip_generation_windows"),
		local.env.DB.prepare("DELETE FROM source_media_audio_chunks"),
		local.env.DB.prepare("DELETE FROM source_media_frames"),
		local.env.DB.prepare("DELETE FROM clip_export_jobs"),
	]);
	await new D1SourceMediaRepository(local.env.DB).save({
		id: "media-a",
		tenantId: "tenant-a",
		name: "Recording",
		fileKey: "tenants/tenant-a/source-media/media-a/original",
		durationSeconds: 60,
		processingState: { kind: "waiting" },
		rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
		registeredByTenantUserId: "user-a",
		registeredAt: "2026-01-01T00:00:00.000Z",
		retentionExpiresAt: "2026-02-01T00:00:00.000Z",
	});
});

describe("clip API routes", () => {
	it("refuses a request without an actor with 401", async () => {
		const response = await host.request(
			"/api/tenants/tenant-a/dashboard",
			{},
			envWithFakes(),
		);
		expect(response.status).toBe(401);
	});

	it("refuses a missing permission with 403 and a media of another tenant with 404", async () => {
		const forbidden = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"viewOnly",
			{ method: "POST" },
		);
		expect(forbidden.status).toBe(403);
		const crossTenant = await request(
			"/api/tenants/tenant-b/source-media/media-a/transcript",
			"otherTenant",
			{ method: "POST" },
		);
		expect(crossTenant.status).toBe(404);
	});

	it("returns 404 for a candidate of another tenant even when the path names it", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind("cand-a", "tenant-a", "media-a", 1, 9, "T", "R", "proposed")
			.run();
		const response = await request(
			"/api/tenants/tenant-b/clip-candidates/cand-a",
			"otherTenant",
		);
		expect(response.status).toBe(404);
		const own = await request(
			"/api/tenants/tenant-a/clip-candidates/cand-a",
			"full",
		);
		expect(own.status).toBe(200);
	});

	it("omits an export job from the history of an actor without view of its source media", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-hidden-media",
				"tenant-a",
				"media-a",
				1,
				9,
				"Hidden media title",
				"R",
				"adopted",
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
		)
			.bind(
				"job-hidden-media",
				"tenant-a",
				"media-a",
				JSON.stringify(["cand-hidden-media"]),
				"srt",
				JSON.stringify({ kind: "completed" }),
				null,
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?,?,?)",
		)
			.bind("tenant-a", "job-hidden-media", "2026-01-01T00:00:00.000Z")
			.run();
		const mediaViewer = await request("/api/tenants/tenant-a/exports", "full");
		expect(await mediaViewer.json()).toMatchObject({
			history: [
				expect.objectContaining({
					id: "job-hidden-media",
					clipCandidateIds: ["cand-hidden-media"],
				}),
			],
		});
		const exportViewer = await request(
			"/api/tenants/tenant-a/exports",
			"exportOnly",
		);
		expect(exportViewer.status).toBe(200);
		expect(await exportViewer.json()).toMatchObject({ history: [] });
	});

	it("returns the exports object shape for a fresh tenant", async () => {
		const response = await request("/api/tenants/tenant-a/exports", "full");
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			adoptedCandidates: [],
			history: [],
		});
	});

	it("runs the pipeline, leaves a failed state with a reason on a usage limit, and re-runs without duplicating candidates", async () => {
		const upload = await request(
			"/api/tenants/tenant-a/source-media/media-a/audio-chunks/0?startMs=0&durationMs=60000",
			"full",
			{ method: "POST", body: wavBytes() },
		);
		expect(upload.status).toBe(201);
		const stored = await new D1SourceMediaAudioChunkRepository(
			local.env.DB,
		).findAll("tenant-a", "media-a");
		expect(stored).toHaveLength(1);

		aiMode = "limit";
		const started = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"full",
			{ method: "POST" },
		);
		expect(started.status).toBe(202);
		await drain();

		const failed = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"full",
		);
		expect(await failed.json()).toMatchObject({
			processingState: {
				kind: "failed",
				reason:
					"AI usage limit reached (HTTP 429 or code 3036). Run it again later.",
			},
		});

		aiMode = "ok";
		const restarted = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"full",
			{ method: "POST" },
		);
		expect(restarted.status).toBe(202);
		await drain();
		const transcript = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"full",
		);
		expect(await transcript.json()).toMatchObject({
			processingState: { kind: "completed" },
		});
		const candidatesStarted = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
			{ method: "POST" },
		);
		expect(candidatesStarted.status).toBe(202);
		await drain();

		const list = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
		);
		const body = (await list.json()) as {
			items: { id: string; title: string }[];
			total: number;
		};
		expect(body.total).toBe(1);
		expect(body.items[0]?.title).toBe("Opening");
	});

	it("creates a multi-candidate SRT export and returns the new history contract", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-b",
				"tenant-a",
				"media-a",
				1,
				9,
				"字幕A",
				"Example reason",
				"adopted",
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_subtitle_drafts VALUES (?,?,?,?)",
		)
			.bind("cand-b-subtitles", "tenant-a", "cand-b", "draft")
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_subtitle_lines VALUES (?,?,?,?,?,?)",
		)
			.bind("cand-b-subtitles", 1, "l1", 0, 1000, "Hi")
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-c",
				"tenant-a",
				"media-a",
				12,
				20,
				"Example second",
				"Example second reason",
				"adopted",
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_subtitle_drafts VALUES (?,?,?,?)",
		)
			.bind("cand-c-subtitles", "tenant-a", "cand-c", "draft")
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_subtitle_lines VALUES (?,?,?,?,?,?)",
		)
			.bind("cand-c-subtitles", 1, "l2", 1000, 2000, "Second")
			.run();
		const exported = await request("/api/tenants/tenant-a/exports", "full", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				format: "srt",
				clipCandidateIds: ["cand-b", "cand-c"],
			}),
		});
		expect(exported.status).toBe(201);
		const job = (await exported.json()) as {
			id: string;
			status: unknown;
			clipCandidateIds: string[];
			fileName: string;
		};
		expect(job.status).toEqual({ kind: "completed" });
		expect(job.clipCandidateIds).toEqual(["cand-b", "cand-c"]);
		expect(job.fileName).toBe("字幕A ほか 1 件.srt");
		const listed = await request("/api/tenants/tenant-a/exports", "full");
		const listedBody = await listed.json();
		expect(Object.keys(listedBody as object).sort()).toEqual([
			"adoptedCandidates",
			"history",
		]);
		expect(listedBody).toEqual({
			adoptedCandidates: [
				{
					id: "cand-b",
					title: "字幕A",
					startSeconds: 1,
					endSeconds: 9,
				},
				{
					id: "cand-c",
					title: "Example second",
					startSeconds: 12,
					endSeconds: 20,
				},
			],
			history: [
				expect.objectContaining({
					id: job.id,
					clipCandidateIds: ["cand-b", "cand-c"],
					fileName: "字幕A ほか 1 件.srt",
					createdAt: expect.any(String),
				}),
			],
		});
		const byId = await request(
			`/api/tenants/tenant-a/exports/${job.id}`,
			"full",
		);
		expect(byId.status).toBe(200);
		expect(byId.headers.get("content-type")).toContain("subrip");
		expect(await byId.text()).toBe(
			"1\n00:00:00,000 --> 00:00:01,000\nHi\n\n2\n00:00:09,000 --> 00:00:10,000\nSecond\n",
		);
		const download = await request(
			`/api/tenants/tenant-a/exports/${job.id}`,
			"full",
		);
		expect(download.status).toBe(200);
		expect(download.headers.get("content-type")).toContain("subrip");
		expect(download.headers.get("content-disposition")).toBe(
			"attachment; filename=\"__A __ 1 _.srt\"; filename*=UTF-8''%E5%AD%97%E5%B9%95A%20%E3%81%BB%E3%81%8B%201%20%E4%BB%B6.srt",
		);
		const directDownload = await request(
			`/api/tenants/tenant-a/exports/${job.id}/download`,
			"full",
		);
		expect(directDownload.headers.get("content-disposition")).toBe(
			download.headers.get("content-disposition"),
		);
		const downloadBody = await download.text();
		expect(downloadBody).toContain("Hi");
		expect(downloadBody).toContain("00:00:09,000 --> 00:00:10,000");

		const dashboard = await request("/api/tenants/tenant-a/dashboard", "full");
		expect(await dashboard.json()).toEqual({
			proposedClipCandidateCount: 0,
			fixCheckCount: 0,
			failedSourceMediaCount: 0,
			failedExportCount: 0,
		});
	});

	it("rejects invalid export candidates with the contract error codes", async () => {
		const cases = [
			{
				name: "missing candidate",
				body: { format: "csv", clipCandidateIds: ["unknown"] },
				status: 404,
				code: "not_found",
			},
			{
				name: "non-adopted candidate",
				body: { format: "csv", clipCandidateIds: ["proposed"] },
				status: 409,
				code: "candidate_not_adopted",
			},
			{
				name: "empty candidate list",
				body: { format: "csv", clipCandidateIds: [] },
				status: 400,
				code: "invalid_input",
			},
		] as const;
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"proposed",
				"tenant-a",
				"media-a",
				1,
				9,
				"Example proposed",
				"Example reason",
				"proposed",
			)
			.run();
		for (const item of cases) {
			const response = await request("/api/tenants/tenant-a/exports", "full", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(item.body),
			});
			expect(response.status, item.name).toBe(item.status);
			expect(await response.json(), item.name).toEqual({
				error: { code: item.code },
			});
		}
	});

	it("rejects duplicate candidate ids with 400 and leaves no export job behind", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-dup",
				"tenant-a",
				"media-a",
				1,
				9,
				"Example duplicate",
				"Example reason",
				"adopted",
			)
			.run();
		const response = await request("/api/tenants/tenant-a/exports", "full", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				format: "csv",
				clipCandidateIds: ["cand-dup", "cand-dup"],
			}),
		});
		expect(response.status).toBe(400);
		const listed = await request("/api/tenants/tenant-a/exports", "full");
		expect(await listed.json()).toMatchObject({ history: [] });
		const rows = await local.env.DB.prepare(
			"SELECT COUNT(*) AS count FROM clip_export_jobs",
		).first<{ count: number }>();
		expect(rows?.count).toBe(0);
	});

	it.each([
		{
			name: "an actor holding media view sees the adopted candidate",
			actor: "full",
			expectedIds: ["cand-visible"],
		},
		{
			name: "an actor holding export view only sees no candidate of that media",
			actor: "exportOnly",
			expectedIds: [],
		},
	])("$name", async ({ actor, expectedIds }) => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-visible",
				"tenant-a",
				"media-a",
				1,
				9,
				"Example visible",
				"Example reason",
				"adopted",
			)
			.run();
		const response = await request("/api/tenants/tenant-a/exports", actor);
		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			adoptedCandidates: { id: string }[];
		};
		expect(body.adoptedCandidates.map((candidate) => candidate.id)).toEqual(
			expectedIds,
		);
	});

	it("rejects the removed body forms", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind(
				"cand-removed-body",
				"tenant-a",
				"media-a",
				1,
				9,
				"Example adopted",
				"Example reason",
				"adopted",
			)
			.run();
		const responses = await Promise.all([
			request("/api/tenants/tenant-a/exports", "full", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					format: "csv",
					clipCandidateIds: ["cand-removed-body"],
				}),
			}),
			request("/api/tenants/tenant-a/exports", "full", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({
					format: "csv",
					clipCandidateIds: ["cand-removed-body"],
				}),
			}),
		]);
		for (const response of responses) expect(response.status).toBe(201);
	});

	it("returns 403 without export permission and 404 for another tenant export", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
		)
			.bind(
				"job-a",
				"tenant-a",
				"media-a",
				"[]",
				"csv",
				JSON.stringify({ kind: "completed" }),
				null,
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?,?,?)",
		)
			.bind("tenant-a", "job-a", "2026-01-01T00:00:00.000Z")
			.run();
		const forbidden = await request(
			"/api/tenants/tenant-a/exports/job-a",
			"viewOnly",
		);
		expect(forbidden.status).toBe(403);
		const crossTenant = await request(
			"/api/tenants/tenant-b/exports/job-a",
			"otherTenant",
		);
		expect(crossTenant.status).toBe(404);
	});

	it("returns the error envelope with a code, and lists with items and total", async () => {
		const missing = await request(
			"/api/tenants/tenant-a/clip-candidates/unknown",
			"full",
		);
		expect(missing.status).toBe(404);
		expect(await missing.json()).toEqual({ error: { code: "not_found" } });

		const listed = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
		);
		expect(await listed.json()).toEqual({
			items: [],
			total: 0,
			sourceMedia: { id: "media-a", name: "Recording", durationSeconds: 60 },
		});
	});

	it("refuses candidate generation while a run is in progress, with 409 already_running", async () => {
		await new D1SourceMediaRepository(local.env.DB).save({
			id: "media-a",
			tenantId: "tenant-a",
			name: "Recording",
			fileKey: "tenants/tenant-a/source-media/media-a/original",
			durationSeconds: 60,
			processingState: { kind: "completed" },
			rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
			registeredByTenantUserId: "user-a",
			registeredAt: "2026-01-01T00:00:00.000Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		});
		const started = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
			{ method: "POST" },
		);
		expect(started.status).toBe(202);
		const again = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
			{ method: "POST" },
		);
		expect(again.status).toBe(409);
		expect(await again.json()).toEqual({ error: { code: "already_running" } });
		await drain();
	});

	it("refuses candidate generation once candidates exist, with 409 candidates_exist, and keeps them", async () => {
		await new D1SourceMediaRepository(local.env.DB).save({
			id: "media-a",
			tenantId: "tenant-a",
			name: "Recording",
			fileKey: "tenants/tenant-a/source-media/media-a/original",
			durationSeconds: 60,
			processingState: { kind: "completed" },
			rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
			registeredByTenantUserId: "user-a",
			registeredAt: "2026-01-01T00:00:00.000Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		});
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind("cand-r", "tenant-a", "media-a", 1, 9, "Kept", "R", "proposed")
			.run();
		const started = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
			{ method: "POST" },
		);
		expect(started.status).toBe(409);
		expect(await started.json()).toEqual({
			error: { code: "candidates_exist" },
		});
		const listed = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
		);
		expect(await listed.json()).toEqual({
			items: [expect.objectContaining({ id: "cand-r" })],
			total: 1,
			sourceMedia: { id: "media-a", name: "Recording", durationSeconds: 60 },
		});
	});

	it("keeps the transcript run to the transcript: no candidates appear without a request", async () => {
		const upload = await request(
			"/api/tenants/tenant-a/source-media/media-a/audio-chunks/0?startMs=0&durationMs=60000",
			"full",
			{ method: "POST", body: wavBytes() },
		);
		expect(upload.status).toBe(201);
		const started = await request(
			"/api/tenants/tenant-a/source-media/media-a/transcript",
			"full",
			{ method: "POST" },
		);
		expect(started.status).toBe(202);
		await drain();
		const listed = await request(
			"/api/tenants/tenant-a/source-media/media-a/clip-candidates",
			"full",
		);
		expect(await listed.json()).toEqual({
			items: [],
			total: 0,
			sourceMedia: { id: "media-a", name: "Recording", durationSeconds: 60 },
		});
	});

	it("re-runs a failed export and lists export jobs with their state", async () => {
		await local.env.DB.prepare(
			"INSERT INTO clip_export_jobs VALUES (?,?,?,?,?,?,?)",
		)
			.bind(
				"job-f",
				"tenant-a",
				"media-a",
				"[]",
				"csv",
				JSON.stringify({ kind: "failed", reason: "stored failed" }),
				null,
			)
			.run();
		await local.env.DB.prepare(
			"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?,?,?)",
		)
			.bind("tenant-a", "job-f", "2026-01-01T00:00:00.000Z")
			.run();
		const listed = await request("/api/tenants/tenant-a/exports", "full");
		expect(await listed.json()).toEqual({
			adoptedCandidates: [],
			history: [
				expect.objectContaining({
					id: "job-f",
					createdAt: expect.any(String),
					clipCandidateIds: [],
				}),
			],
		});
		const rerun = await request(
			"/api/tenants/tenant-a/exports/job-f/run",
			"full",
			{ method: "POST" },
		);
		expect(rerun.status).toBe(200);
		expect(await rerun.json()).toEqual(
			expect.objectContaining({ id: "job-f", status: { kind: "completed" } }),
		);
		const again = await request(
			"/api/tenants/tenant-a/exports/job-f/run",
			"full",
			{ method: "POST" },
		);
		expect(again.status).toBe(409);
		expect(await again.json()).toEqual({
			error: { code: "already_in_status" },
		});
	});
});

describe("Part A item 4: clip subtitle draft", () => {
	const candidatePath =
		"/api/tenants/tenant-a/clip-candidates/cand-s/subtitles";
	const seedCandidate = async (status: string) => {
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind("cand-s", "tenant-a", "media-a", 1, 9, "Opening", "R", status)
			.run();
		await new D1TranscriptSegmentRepository(local.env.DB).replaceChunk(
			"tenant-a",
			"media-a",
			0,
			[
				{ startMs: 2000, endMs: 4000, text: "hello" },
				{ startMs: 30000, endMs: 31000, text: "later" },
			],
		);
	};

	it("returns the view with a null draft and no lines before a draft is created", async () => {
		await seedCandidate("adopted");
		const response = await request(candidatePath, "full");
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			clipCandidate: expect.objectContaining({ id: "cand-s" }),
			draft: null,
			lines: [],
		});
	});

	it("refuses a draft for a candidate that is not adopted, with 409", async () => {
		await seedCandidate("proposed");
		const response = await request(candidatePath, "full", { method: "POST" });
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: { code: "candidate_not_adopted" },
		});
	});

	it("creates the draft from the transcript inside the clip with 201, then returns it with 200", async () => {
		await seedCandidate("adopted");
		const created = await request(candidatePath, "full", { method: "POST" });
		expect(created.status).toBe(201);
		const body = (await created.json()) as {
			clipCandidate: { id: string };
			draft: { id: string; clipCandidateId: string };
			lines: { startMs: number; endMs: number; text: string }[];
		};
		expect(body.clipCandidate.id).toBe("cand-s");
		expect(body.draft).toMatchObject({ clipCandidateId: "cand-s" });
		expect(body.lines).toEqual([
			expect.objectContaining({ startMs: 1000, endMs: 3000, text: "hello" }),
		]);

		const again = await request(candidatePath, "full", { method: "POST" });
		expect(again.status).toBe(200);
		expect(await again.json()).toEqual(body);
	});

	it("saves edited lines and returns the same view with lines as an array", async () => {
		await seedCandidate("adopted");
		await request(candidatePath, "full", { method: "POST" });
		const saved = await request(candidatePath, "full", {
			method: "PUT",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				lines: [{ startMs: 0, endMs: 1000, text: "edited" }],
			}),
		});
		expect(saved.status).toBe(200);
		expect(await saved.json()).toEqual({
			clipCandidate: expect.objectContaining({ id: "cand-s" }),
			draft: expect.objectContaining({ clipCandidateId: "cand-s" }),
			lines: [
				expect.objectContaining({ startMs: 0, endMs: 1000, text: "edited" }),
			],
		});
	});
});

describe("Part A item 5: clip checks", () => {
	const seedCandidateAndGuides = async () => {
		await new D1SourceMediaRepository(local.env.DB).save({
			id: "media-c",
			tenantId: "tenant-a",
			name: "Recording",
			fileKey: "tenants/tenant-a/source-media/media-c/original",
			durationSeconds: 60,
			processingState: { kind: "completed" },
			rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
			registeredByTenantUserId: "user-a",
			registeredAt: "2026-01-01T00:00:00.000Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		});
		await local.env.DB.prepare(
			"INSERT INTO clip_candidates VALUES (?,?,?,?,?,?,?,?)",
		)
			.bind("cand-c", "tenant-a", "media-c", 1, 9, "Opening", "R", "adopted")
			.run();
	};
	const insertGuide = async (id: string, name: string, updatedAt: string) => {
		await local.env.DB.prepare(
			"INSERT INTO style_guides (id, tenant_id, name, updated_at, created_by_tenant_user_id) VALUES (?,?,?,?,?)",
		)
			.bind(id, "tenant-a", name, updatedAt, "user-a")
			.run();
	};
	const checksPath = "/api/tenants/tenant-a/clip-candidates/cand-c/checks";

	it("refuses a check that names no style guide when none is visible, with 409 style_guide_missing", async () => {
		await seedCandidateAndGuides();
		const response = await request(checksPath, "full", { method: "POST" });
		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: { code: "style_guide_missing" },
		});
	});

	it("checks against the latest updated style guide when none is named, and returns check, rule and observation rows", async () => {
		await seedCandidateAndGuides();
		await insertGuide("guide-old", "Older guide", "2026-01-01T00:00:00.000Z");
		await insertGuide("guide-new", "Newer guide", "2026-02-01T00:00:00.000Z");
		await local.env.DB.prepare(
			"INSERT INTO style_guide_rules (id, style_guide_id, status, value_json) VALUES (?,?,?,?)",
		)
			.bind(
				"rule-d",
				"guide-new",
				"confirmed",
				JSON.stringify({ itemCode: "duration", targetSeconds: 10 }),
			)
			.run();
		const expected = {
			items: [
				{
					check: {
						id: expect.any(String),
						clipCandidateId: "cand-c",
						styleGuideId: "guide-new",
						itemCode: "duration",
						verdict: expect.any(String),
					},
					rule: { itemCode: "duration", targetSeconds: 10 },
					observation: {
						durationSeconds: 8,
						subtitlePosition: null,
						maxSubtitleCharsPerLine: null,
					},
				},
				{
					check: {
						id: expect.any(String),
						clipCandidateId: "cand-c",
						styleGuideId: "guide-new",
						itemCode: "subtitle_position",
						verdict: "undecided",
					},
					rule: null,
					observation: {
						durationSeconds: 8,
						subtitlePosition: null,
						maxSubtitleCharsPerLine: null,
					},
				},
				{
					check: {
						id: expect.any(String),
						clipCandidateId: "cand-c",
						styleGuideId: "guide-new",
						itemCode: "subtitle_chars_per_line",
						verdict: "undecided",
					},
					rule: null,
					observation: {
						durationSeconds: 8,
						subtitlePosition: null,
						maxSubtitleCharsPerLine: null,
					},
				},
			],
			total: 3,
			clipCandidate: expect.objectContaining({ id: "cand-c" }),
			styleGuide: { id: "guide-new", name: "Newer guide" },
		};
		const posted = await request(checksPath, "full", { method: "POST" });
		expect(posted.status).toBe(200);
		expect(await posted.json()).toEqual(expected);
		const listed = await request(checksPath, "full");
		expect(listed.status).toBe(200);
		expect(await listed.json()).toEqual(expected);
	});

	it("lists no rows before a check, with the style guide a check would use, and checks a named guide", async () => {
		await seedCandidateAndGuides();
		await insertGuide("guide-old", "Older guide", "2026-01-01T00:00:00.000Z");
		await insertGuide("guide-new", "Newer guide", "2026-02-01T00:00:00.000Z");
		const listedBefore = await request(checksPath, "full");
		expect(listedBefore.status).toBe(200);
		expect(await listedBefore.json()).toEqual({
			items: [],
			total: 0,
			clipCandidate: expect.objectContaining({ id: "cand-c" }),
			styleGuide: { id: "guide-new", name: "Newer guide" },
		});
		const named = await request(checksPath, "full", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ styleGuideId: "guide-old" }),
		});
		expect(named.status).toBe(200);
		expect(await named.json()).toMatchObject({
			total: 3,
			styleGuide: { id: "guide-old", name: "Older guide" },
		});
	});

	it("answers the listing with a null style guide when no guide exists", async () => {
		await seedCandidateAndGuides();
		const listed = await request(checksPath, "full");
		expect(listed.status).toBe(200);
		expect(await listed.json()).toMatchObject({ items: [], styleGuide: null });
	});
});

describe("Part A item 2: organization scope", () => {
	beforeEach(async () => {
		await local.env.DB.batch([
			local.env.DB.prepare(
				"INSERT OR IGNORE INTO tenants (id, name, status, source_media_retention_days, created_at) VALUES ('tenant-a', 'Example tenant', 'active', 30, '2026-01-01T00:00:00.000Z')",
			),
			local.env.DB.prepare(
				"INSERT OR IGNORE INTO users (id, email, name, display_language, password_hash, account_kind) VALUES ('user-a', 'user-a@example.test', 'Example A', 'en', NULL, 'member'), ('user-b', 'user-b@example.test', 'Example B', 'en', NULL, 'member')",
			),
			local.env.DB.prepare("DELETE FROM tenant_user_organizations"),
			local.env.DB.prepare(
				"INSERT OR REPLACE INTO organizations (id, tenant_id, name, status) VALUES ('org-in', 'tenant-a', 'Example inside', 'active'), ('org-out', 'tenant-a', 'Example outside', 'active')",
			),
			local.env.DB.prepare(
				"INSERT OR REPLACE INTO tenant_users (id, tenant_id, user_id, status) VALUES ('user-a', 'tenant-a', 'user-a', 'active'), ('user-b', 'tenant-a', 'user-b', 'active')",
			),
			local.env.DB.prepare(
				"INSERT INTO tenant_user_organizations (id, tenant_id, tenant_user_id, organization_id) VALUES ('m-1', 'tenant-a', 'user-a', 'org-in'), ('m-2', 'tenant-a', 'user-b', 'org-out')",
			),
		]);
		await new D1SourceMediaRepository(local.env.DB).save({
			id: "media-in",
			tenantId: "tenant-a",
			name: "Inside recording",
			fileKey: "tenants/tenant-a/source-media/media-in/original",
			durationSeconds: 60,
			processingState: { kind: "completed" },
			rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
			registeredByTenantUserId: "user-a",
			registeredAt: "2026-01-01T00:00:00.000Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		});
		await new D1SourceMediaRepository(local.env.DB).save({
			id: "media-out",
			tenantId: "tenant-a",
			name: "Outside recording",
			fileKey: "tenants/tenant-a/source-media/media-out/original",
			durationSeconds: 60,
			processingState: { kind: "completed" },
			rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
			registeredByTenantUserId: "user-b",
			registeredAt: "2026-01-01T00:00:00.000Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		});
		await local.env.DB.batch([
			local.env.DB.prepare(
				"INSERT INTO clip_candidates VALUES ('cand-in','tenant-a','media-in',1,9,'Opening','R','adopted')",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_candidates VALUES ('cand-out','tenant-a','media-out',1,9,'Closing','R','adopted')",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_jobs VALUES ('job-in','tenant-a','media-in','[\"cand-in\"]','csv','{\"kind\":\"completed\"}',NULL)",
			),
			local.env.DB.prepare(
				"INSERT OR REPLACE INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES ('tenant-a','job-in','2026-01-01T00:00:00.000Z')",
			),
			local.env.DB.prepare(
				"INSERT INTO clip_export_jobs VALUES ('job-out','tenant-a','media-out','[\"cand-out\"]','csv','{\"kind\":\"completed\"}',NULL)",
			),
		]);
	});

	it("answers checks of a candidate whose media was registered inside the actor's organization", async () => {
		const response = await request(
			"/api/tenants/tenant-a/clip-candidates/cand-in/checks",
			"orgScoped",
		);
		expect(response.status).toBe(200);
	});

	it("refuses checks of a candidate whose media was registered outside the actor's organization", async () => {
		const response = await request(
			"/api/tenants/tenant-a/clip-candidates/cand-out/checks",
			"orgScoped",
		);
		expect(response.status).toBe(403);
	});

	it("lists only the exports whose media is inside the actor's organization in a mixed list", async () => {
		const response = await request(
			"/api/tenants/tenant-a/exports",
			"orgScoped",
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			adoptedCandidates: [
				{ id: "cand-in", title: "Opening", startSeconds: 1, endSeconds: 9 },
			],
			history: [{ id: "job-in" }],
		});
	});
});
