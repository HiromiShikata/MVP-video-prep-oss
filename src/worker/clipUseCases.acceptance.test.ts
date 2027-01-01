import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebCryptoPasswordHasher } from "../adapter/external/WebCryptoPasswordHasher";
import { fail, succeed } from "../domain/result";
import { updateClipCandidate } from "../domain/usecase/clip/clipCandidates";
import { continueTranscription } from "../domain/usecase/clip/continueTranscription";
import { startClipCandidateGeneration } from "../domain/usecase/clip/startClipCandidateGeneration";
import { startTranscription } from "../domain/usecase/clip/startTranscription";
import {
	completeChunks,
	createClipFakes,
	FakeCandidateGenerator,
	FakeTranscription,
	fullClipActor,
	mediaFixture,
	okSegments,
	tenantId as fixtureTenantId,
} from "../../tests/support/clipTestDoubles";
import type { Env } from "./env";
import worker from "./index";

const origin = "https://stylecut.test";
const password = "acceptance-password";
const persistDirectory = mkdtempSync(
	join(tmpdir(), "stylecut-clip-acceptance-"),
);
const longRetention = "2099-01-01T00:00:00.000Z";
const registeredAt = "2026-12-01T00:00:00.000Z";
const itemCodes = ["duration", "subtitle_position", "subtitle_chars_per_line"];

type Json = Record<string, unknown>;

let env: Env;
let disposePlatform: (() => Promise<void>) | undefined;

const applyMigrations = async (database: D1Database): Promise<void> => {
	for (const file of readdirSync(join(process.cwd(), "migrations"))
		.filter((name) => name.endsWith(".sql"))
		.sort()) {
		const sql = readFileSync(join(process.cwd(), "migrations", file), "utf8");
		await database.batch(
			sql
				.split(";")
				.map((value) => value.trim())
				.filter((value) => value.length > 0)
				.map((statement) => database.prepare(statement)),
		);
	}
};

const statement = (database: D1Database, sql: string, values: unknown[]) =>
	database.prepare(sql).bind(...values);

const seedUser = async (
	database: D1Database,
	input: {
		tenantId: string;
		userId: string;
		tenantUserId: string;
		email: string;
		roleId: string;
		roleName: string;
		roleKind: "owner" | "custom";
	},
): Promise<void> => {
	const passwordHash = await new WebCryptoPasswordHasher().hash(password);
	await statement(
		database,
		"INSERT OR IGNORE INTO tenants (id, name, status, source_media_retention_days, created_at) VALUES (?, ?, ?, ?, ?)",
		[input.tenantId, input.tenantId, "active", 30, registeredAt],
	).run();
	await statement(
		database,
		"INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (?, ?, ?, ?, ?, ?)",
		[input.userId, input.email, input.userId, "ja", passwordHash, "member"],
	).run();
	await statement(
		database,
		"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?)",
		[input.tenantUserId, input.tenantId, input.userId, "active"],
	).run();
	await statement(
		database,
		"INSERT INTO roles (id, tenant_id, name, kind) VALUES (?, ?, ?, ?)",
		[input.roleId, input.tenantId, input.roleName, input.roleKind],
	).run();
	await statement(
		database,
		"INSERT INTO tenant_user_roles (id, tenant_id, tenant_user_id, role_id) VALUES (?, ?, ?, ?)",
		[
			`${input.tenantUserId}-role`,
			input.tenantId,
			input.tenantUserId,
			input.roleId,
		],
	).run();
};

const grant = async (
	database: D1Database,
	roleId: string,
	code: string,
	operations: string[],
	scope: string,
): Promise<void> => {
	await statement(
		database,
		"INSERT INTO role_permissions (id, role_id, permission_code, operations, visible_scope) VALUES (?, ?, ?, ?, ?)",
		[`${roleId}-${code}`, roleId, code, JSON.stringify(operations), scope],
	).run();
};

const media = async (
	database: D1Database,
	input: {
		id: string;
		tenantId: string;
		registeredBy: string;
		duration: number;
		state: string;
	},
): Promise<void> => {
	await statement(
		database,
		"INSERT INTO source_media (id, tenant_id, name, file_key, duration_seconds, processing_state_json, rights_confirmed_at, registered_by_tenant_user_id, registered_at, retention_expires_at, content_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		[
			input.id,
			input.tenantId,
			input.id,
			`${input.tenantId}/${input.id}/video.mp4`,
			input.duration,
			input.state,
			registeredAt,
			input.registeredBy,
			registeredAt,
			longRetention,
			"video/mp4",
		],
	).run();
};

const candidate = async (
	database: D1Database,
	input: {
		id: string;
		tenantId: string;
		mediaId: string;
		start: number;
		end: number;
		title: string;
		reason: string;
		status: string;
	},
): Promise<void> => {
	await statement(
		database,
		"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		[
			input.id,
			input.tenantId,
			input.mediaId,
			input.start,
			input.end,
			input.title,
			input.reason,
			input.status,
		],
	).run();
};

const subtitleLines = async (
	database: D1Database,
	draftId: string,
	candidateId: string,
	tenantId: string,
	lines: [number, number, string][],
): Promise<void> => {
	await statement(
		database,
		"INSERT INTO clip_subtitle_drafts (id, tenant_id, clip_candidate_id, status) VALUES (?, ?, ?, ?)",
		[draftId, tenantId, candidateId, "draft"],
	).run();
	for (const [index, [startMs, endMs, text]] of lines.entries()) {
		await statement(
			database,
			"INSERT INTO clip_subtitle_lines (subtitle_draft_id, line_index, id, start_ms, end_ms, text) VALUES (?, ?, ?, ?, ?, ?)",
			[draftId, index, `${draftId}-line-${index}`, startMs, endMs, text],
		).run();
	}
};

const seed = async (database: D1Database): Promise<void> => {
	await seedUser(database, {
		tenantId: "tenant-a",
		userId: "user-owner",
		tenantUserId: "tu-owner",
		email: "owner@a.example",
		roleId: "role-owner-a",
		roleName: "Owner",
		roleKind: "owner",
	});
	await seedUser(database, {
		tenantId: "tenant-a",
		userId: "user-editor",
		tenantUserId: "tu-editor",
		email: "editor@a.example",
		roleId: "role-editor-a",
		roleName: "Editor",
		roleKind: "custom",
	});
	await seedUser(database, {
		tenantId: "tenant-a",
		userId: "user-viewer",
		tenantUserId: "tu-viewer",
		email: "viewer@a.example",
		roleId: "role-viewer-a",
		roleName: "Viewer",
		roleKind: "custom",
	});
	await grant(database, "role-editor-a", "style_guide", ["view"], "tenant");
	await grant(database, "role-editor-a", "media", ["view", "register"], "own");
	await grant(
		database,
		"role-editor-a",
		"clip_subtitle",
		["view", "edit", "check"],
		"own",
	);
	await grant(database, "role-editor-a", "export", ["view"], "own");
	await grant(database, "role-viewer-a", "style_guide", ["view"], "tenant");
	await seedUser(database, {
		tenantId: "tenant-b",
		userId: "user-b",
		tenantUserId: "tu-b",
		email: "owner@b.example",
		roleId: "role-owner-b",
		roleName: "Owner",
		roleKind: "owner",
	});
	await seedUser(database, {
		tenantId: "tenant-c",
		userId: "user-c",
		tenantUserId: "tu-c",
		email: "owner@c.example",
		roleId: "role-owner-c",
		roleName: "Owner",
		roleKind: "owner",
	});
	await seedUser(database, {
		tenantId: "tenant-d",
		userId: "user-d",
		tenantUserId: "tu-d",
		email: "owner@d.example",
		roleId: "role-owner-d",
		roleName: "Owner",
		roleKind: "owner",
	});

	await statement(
		database,
		"INSERT INTO style_guides (id, tenant_id, name, updated_at, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?)",
		["sg-a", "tenant-a", "Shared style", registeredAt, "tu-owner"],
	).run();
	await statement(
		database,
		"INSERT INTO style_guide_rules (id, style_guide_id, status, value_json) VALUES (?, ?, ?, ?)",
		[
			"rule-duration",
			"sg-a",
			"confirmed",
			JSON.stringify({ itemCode: "duration", targetSeconds: 60 }),
		],
	).run();
	await statement(
		database,
		"INSERT INTO style_guide_rules (id, style_guide_id, status, value_json) VALUES (?, ?, ?, ?)",
		[
			"rule-position",
			"sg-a",
			"confirmed",
			JSON.stringify({ itemCode: "subtitle_position", position: "bottom" }),
		],
	).run();

	await media(database, {
		id: "media-a1",
		tenantId: "tenant-a",
		registeredBy: "tu-owner",
		duration: 300,
		state: '{"kind":"completed"}',
	});
	await media(database, {
		id: "media-a2",
		tenantId: "tenant-a",
		registeredBy: "tu-editor",
		duration: 300,
		state: '{"kind":"completed"}',
	});
	await candidate(database, {
		id: "cand-a1",
		tenantId: "tenant-a",
		mediaId: "media-a1",
		start: 10,
		end: 70,
		title: "Opening",
		reason: "Strong opening",
		status: "adopted",
	});
	await candidate(database, {
		id: "cand-a2",
		tenantId: "tenant-a",
		mediaId: "media-a1",
		start: 100,
		end: 130,
		title: "Closing",
		reason: "=1+1",
		status: "adopted",
	});
	await candidate(database, {
		id: "cand-a3",
		tenantId: "tenant-a",
		mediaId: "media-a1",
		start: 200,
		end: 300,
		title: "Long scene",
		reason: "Long",
		status: "adopted",
	});
	await candidate(database, {
		id: "cand-a4",
		tenantId: "tenant-a",
		mediaId: "media-a1",
		start: 5,
		end: 15,
		title: "Short",
		reason: "Short reason",
		status: "proposed",
	});
	await candidate(database, {
		id: "cand-b1",
		tenantId: "tenant-a",
		mediaId: "media-a2",
		start: 10,
		end: 40,
		title: "Editor clip",
		reason: "Editor reason",
		status: "proposed",
	});
	await subtitleLines(database, "sd-a1", "cand-a1", "tenant-a", [
		[0, 2000, "Hello"],
		[2000, 4000, "World"],
	]);
	await subtitleLines(database, "sd-a2", "cand-a2", "tenant-a", [
		[0, 1500, "Thanks"],
	]);

	await media(database, {
		id: "media-b1",
		tenantId: "tenant-b",
		registeredBy: "tu-b",
		duration: 100,
		state: '{"kind":"completed"}',
	});
	await candidate(database, {
		id: "cand-b9",
		tenantId: "tenant-b",
		mediaId: "media-b1",
		start: 0,
		end: 10,
		title: "Other tenant",
		reason: "Other",
		status: "proposed",
	});

	await media(database, {
		id: "media-c1",
		tenantId: "tenant-c",
		registeredBy: "tu-c",
		duration: 100,
		state: '{"kind":"completed"}',
	});
	await candidate(database, {
		id: "cand-c1",
		tenantId: "tenant-c",
		mediaId: "media-c1",
		start: 0,
		end: 10,
		title: "No style",
		reason: "No style",
		status: "proposed",
	});
	await candidate(database, {
		id: "cand-c2",
		tenantId: "tenant-c",
		mediaId: "media-c1",
		start: 20,
		end: 30,
		title: "Export clip",
		reason: "Export",
		status: "adopted",
	});
	await subtitleLines(database, "sd-c2", "cand-c2", "tenant-c", [
		[0, 1000, "Export line"],
	]);
	await statement(
		database,
		"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[
			"job-c1",
			"tenant-c",
			"media-c1",
			'["cand-c2"]',
			"srt",
			'{"kind":"failed","reason":"encode failed"}',
			null,
		],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[
			"job-c2",
			"tenant-c",
			"media-c1",
			'["cand-c2"]',
			"srt",
			'{"kind":"completed"}',
			null,
		],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?, ?, ?)",
		["tenant-c", "job-c1", registeredAt],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?, ?, ?)",
		["tenant-c", "job-c2", registeredAt],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?, ?, ?)",
		["tenant-c", "job-c1", "Export clip.srt"],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?, ?, ?)",
		["tenant-c", "job-c2", "Export clip.srt"],
	).run();

	await statement(
		database,
		"INSERT INTO style_guides (id, tenant_id, name, updated_at, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?)",
		["sg-d", "tenant-d", "Style D", registeredAt, "tu-d"],
	).run();
	await media(database, {
		id: "media-d1",
		tenantId: "tenant-d",
		registeredBy: "tu-d",
		duration: 100,
		state: '{"kind":"completed"}',
	});
	await media(database, {
		id: "media-d2",
		tenantId: "tenant-d",
		registeredBy: "tu-d",
		duration: 100,
		state: '{"kind":"failed","reason":"model output invalid"}',
	});
	await candidate(database, {
		id: "cand-d1",
		tenantId: "tenant-d",
		mediaId: "media-d1",
		start: 0,
		end: 10,
		title: "D one",
		reason: "D",
		status: "proposed",
	});
	await candidate(database, {
		id: "cand-d2",
		tenantId: "tenant-d",
		mediaId: "media-d1",
		start: 20,
		end: 30,
		title: "D two",
		reason: "D",
		status: "proposed",
	});
	await candidate(database, {
		id: "cand-d3",
		tenantId: "tenant-d",
		mediaId: "media-d1",
		start: 40,
		end: 50,
		title: "D three",
		reason: "D",
		status: "adopted",
	});
	await statement(
		database,
		"INSERT INTO clip_check_runs (clip_candidate_id, tenant_id, style_guide_id, style_guide_name) VALUES (?, ?, ?, ?)",
		["cand-d1", "tenant-d", "sg-d", "Style D"],
	).run();
	await statement(
		database,
		"INSERT INTO clip_candidate_checks (id, tenant_id, clip_candidate_id, style_guide_id, item_code, verdict) VALUES (?, ?, ?, ?, ?, ?)",
		["chk-d1", "tenant-d", "cand-d1", "sg-d", "duration", "fix"],
	).run();
	await statement(
		database,
		"INSERT INTO clip_candidate_checks (id, tenant_id, clip_candidate_id, style_guide_id, item_code, verdict) VALUES (?, ?, ?, ?, ?, ?)",
		["chk-d2", "tenant-d", "cand-d1", "sg-d", "subtitle_position", "match"],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[
			"job-d1",
			"tenant-d",
			"media-d1",
			'["cand-d3"]',
			"srt",
			'{"kind":"completed"}',
			null,
		],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[
			"job-d2",
			"tenant-d",
			"media-d1",
			'["cand-d3"]',
			"csv",
			'{"kind":"failed","reason":"encode failed"}',
			null,
		],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?, ?, ?)",
		["tenant-d", "job-d1", registeredAt],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?, ?, ?)",
		["tenant-d", "job-d2", registeredAt],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?, ?, ?)",
		["tenant-d", "job-d1", "D three.srt"],
	).run();
	await statement(
		database,
		"INSERT INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?, ?, ?)",
		["tenant-d", "job-d2", "D three.csv"],
	).run();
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

const jsonRequest = async (
	path: string,
	method: string,
	body: unknown,
	cookie: string,
): Promise<Response> =>
	await request(
		path,
		{
			method,
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		},
		cookie,
	);

const signIn = async (email: string): Promise<string> => {
	const response = await request("/api/session", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ email, password }),
	});
	expect([200, 201]).toContain(response.status);
	return cookieFrom(response);
};

const readJson = async (response: Response): Promise<Json> =>
	(await response.json()) as Json;

const listOf = (body: Json): Json[] => body.items as Json[];

const wavBytes = (): Uint8Array => {
	const bytes = new Uint8Array(128);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

beforeAll(async () => {
	const platform = await getPlatformProxy({
		persist: { path: persistDirectory },
		remoteBindings: false,
	});
	disposePlatform = platform.dispose;
	if (!("DB" in platform.env) || !("MEDIA" in platform.env))
		throw new Error("Missing local platform bindings");
	env = platform.env as unknown as Env;
	await applyMigrations(env.DB);
	await seed(env.DB);
});

afterAll(async () => {
	if (disposePlatform !== undefined) await disposePlatform();
	rmSync(persistDirectory, { recursive: true, force: true });
});


beforeAll(async () => {
	const formulaCells = ["=formula", "+formula", "-formula", "@formula", "\tformula", "\rformula"];
	for (const [index, reason] of formulaCells.entries()) {
		await candidate(env.DB, {
			id: `cand-csv-${index}`,
			tenantId: "tenant-a",
			mediaId: "media-a1",
			start: 1 + index,
			end: 2 + index,
			title: `CSV ${index}`,
			reason,
			status: "adopted",
		});
	}
});

describe("criteria-based clip use case acceptance", () => {
	it("criterion 8: starts transcription after a failed run and persists the processing state", async () => {
		const cookie = await signIn("owner@d.example");
		for (const [chunkIndex, startMs, durationMs] of [
			[0, 0, 60000],
			[1, 60000, 40000],
		] as const) {
			const uploaded = await request(
				`/api/tenants/tenant-d/source-media/media-d2/audio-chunks/${chunkIndex}?startMs=${startMs}&durationMs=${durationMs}`,
				{
					method: "POST",
					headers: { "content-type": "audio/wav" },
					body: wavBytes(),
				},
				cookie,
			);
			expect(uploaded.status).toBe(201);
		}
		const started = await jsonRequest(
			"/api/tenants/tenant-d/source-media/media-d2/transcript",
			"POST",
			{},
			cookie,
		);
		expect(started.status).toBe(202);
		const readBack = await request(
			"/api/tenants/tenant-d/source-media/media-d2/transcript",
			{},
			cookie,
		);
		expect(readBack.status).toBe(200);
		const body = await readJson(readBack);
		expect((body.processingState as Json).kind).toBe("processing");
		await statement(
			env.DB,
			"UPDATE source_media SET processing_state_json = ? WHERE id = ?",
			['{"kind":"failed","reason":"model output invalid"}', "media-d2"],
		).run();
	});

	it("criterion 8: a candidate generation rerun does not duplicate an existing candidate set", async () => {
		const cookie = await signIn("owner@a.example");
		const before = await request(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			{},
			cookie,
		);
		expect(before.status).toBe(200);
		const beforeCount = (await readJson(before)).total;
		const response = await jsonRequest(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			"POST",
			{},
			cookie,
		);
		expect(response.status).toBe(409);
		expect(((await readJson(response)).error as Json).code).toBe(
			"candidates_exist",
		);
		const candidates = await request(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			{},
			cookie,
		);
		expect(candidates.status).toBe(200);
		expect((await readJson(candidates)).total).toBe(beforeCount);
	});

	it("criterion 9: subtitle rows written through PUT are read back through GET", async () => {
		const cookie = await signIn("owner@a.example");
		const lines = [
			{ startMs: 0, endMs: 1000, text: "persisted first" },
			{ startMs: 1000, endMs: 2000, text: "persisted second" },
		];
		const written = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
			"PUT",
			{ lines },
			cookie,
		);
		expect(written.status).toBe(200);
		const readBack = await request(
			"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
			{},
			cookie,
		);
		expect(readBack.status).toBe(200);
		const rows = (await readJson(readBack)).lines as Json[];
		expect(rows).toHaveLength(lines.length);
		for (const [index, line] of lines.entries()) {
			expect(rows[index]).toMatchObject(line);
		}
	});

	it("criterion 9: reading checks without a usable style guide returns a null styleGuide", async () => {
		const cookie = await signIn("owner@c.example");
		const response = await request(
			"/api/tenants/tenant-c/clip-candidates/cand-c1/checks",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		expect((await readJson(response)).styleGuide).toBeNull();
	});

	it("criterion 10: exports SRT content and applies the multi-candidate time offset", async () => {
		const cookie = await signIn("owner@a.example");
		const created = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{ format: "srt", clipCandidateIds: ["cand-a1", "cand-a2"] },
			cookie,
		);
		expect([200, 201]).toContain(created.status);
		const job = await readJson(created);
		expect(job.fileName).toBe("Opening ほか 1 件.srt");
		const file = await request(
			`/api/tenants/tenant-a/exports/${job.id as string}/download`,
			{},
			cookie,
		);
		expect(file.status).toBe(200);
		expect(await file.text()).toContain("00:01:00,000 --> 00:01:01,500");
	});

	it("criterion 10: exports CSV content with formula escape for every dangerous starting character", async () => {
		const cookie = await signIn("owner@a.example");
		const created = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{
				format: "csv",
				clipCandidateIds: [
					"cand-csv-0",
					"cand-csv-1",
					"cand-csv-2",
					"cand-csv-3",
					"cand-csv-4",
					"cand-csv-5",
				],
			},
			cookie,
		);
		expect([200, 201]).toContain(created.status);
		const job = await readJson(created);
		expect(job.fileName).toBe("CSV 0 ほか 5 件.csv");
		const file = await request(
			`/api/tenants/tenant-a/exports/${job.id as string}`,
			{},
			cookie,
		);
		expect(file.status).toBe(200);
		const csv = await file.text();
		for (const cell of ["=formula", "+formula", "-formula", "@formula", "\tformula", "\rformula"]) {
			expect(csv).toContain(`'${cell}`);
		}
	});

	it("criterion 10: reruns a failed export and rejects rerunning a completed export", async () => {
		const cookie = await signIn("owner@c.example");
		const rerun = await jsonRequest(
			"/api/tenants/tenant-c/exports/job-c1/run",
			"POST",
			{},
			cookie,
		);
		expect(rerun.status).toBe(200);
		expect((await readJson(rerun)).status).toMatchObject({ kind: "completed" });
		const alreadyCompleted = await jsonRequest(
			"/api/tenants/tenant-c/exports/job-c2/run",
			"POST",
			{},
			cookie,
		);
		expect(alreadyCompleted.status).toBe(409);
		expect(((await readJson(alreadyCompleted)).error as Json).code).toBe(
			"already_in_status",
		);
	});

	it("criterion 12: dashboard counts are limited to what each actor may see", async () => {
		const owner = await request(
			"/api/tenants/tenant-d/dashboard",
			{},
			await signIn("owner@d.example"),
		);
		expect(owner.status).toBe(200);
		expect(await readJson(owner)).toMatchObject({
			proposedClipCandidateCount: 2,
			fixCheckCount: 1,
			failedSourceMediaCount: 1,
			failedExportCount: 1,
		});
		const viewer = await request(
			"/api/tenants/tenant-a/dashboard",
			{},
			await signIn("viewer@a.example"),
		);
		expect(viewer.status).toBe(200);
		expect(await readJson(viewer)).toMatchObject({
			proposedClipCandidateCount: 0,
			fixCheckCount: 0,
			failedSourceMediaCount: 0,
			failedExportCount: 0,
		});
	});

	it("criterion 12: source media rows include candidate and fix counts", async () => {
		const response = await request(
			"/api/tenants/tenant-d/source-media",
			{},
			await signIn("owner@d.example"),
		);
		expect(response.status).toBe(200);
		const rows = listOf(await readJson(response));
		expect(rows.find((row) => row.id === "media-d1")).toMatchObject({
			proposedClipCandidateCount: 2,
			fixCheckCount: 1,
		});
	});
});
