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

describe("candidates (criterion 8)", () => {
	it("lists the candidates of a source media with their start, end, title, reason and status", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await request(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const items = listOf(await readJson(response));
		const opening = items.find((item) => item.id === "cand-a1");
		expect(opening).toMatchObject({
			startSeconds: 10,
			endSeconds: 70,
			title: "Opening",
			reason: "Strong opening",
			status: "adopted",
		});
	});

	it("excludes and adopts a candidate by action", async () => {
		const cookie = await signIn("owner@a.example");
		const excluded = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4",
			"PATCH",
			{ action: "exclude" },
			cookie,
		);
		expect(excluded.status).toBe(200);
		const afterExclude = listOf(
			await readJson(
				await request(
					"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
					{},
					cookie,
				),
			),
		);
		expect(afterExclude.find((item) => item.id === "cand-a4")?.status).toBe(
			"excluded",
		);

		const adopted = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4",
			"PATCH",
			{ action: "adopt" },
			cookie,
		);
		expect(adopted.status).toBe(200);
		const afterAdopt = listOf(
			await readJson(
				await request(
					"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
					{},
					cookie,
				),
			),
		);
		expect(afterAdopt.find((item) => item.id === "cand-a4")?.status).toBe(
			"adopted",
		);
	});

	it("revises the start and end of a candidate within the source", async () => {
		const cookie = await signIn("owner@a.example");
		const revised = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4",
			"PATCH",
			{ action: "revise", startSeconds: 20, endSeconds: 30 },
			cookie,
		);
		expect(revised.status).toBe(200);
		const items = listOf(
			await readJson(
				await request(
					"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
					{},
					cookie,
				),
			),
		);
		expect(items.find((item) => item.id === "cand-a4")).toMatchObject({
			startSeconds: 20,
			endSeconds: 30,
		});
	});

	it.each([
		{
			name: "end before start",
			body: { action: "revise", startSeconds: 30, endSeconds: 20 },
		},
		{
			name: "end after the source duration",
			body: { action: "revise", startSeconds: 290, endSeconds: 310 },
		},
		{
			name: "negative start",
			body: { action: "revise", startSeconds: -1, endSeconds: 20 },
		},
		{ name: "unknown action", body: { action: "remove" } },
	])(
		"refuses a revision with $name with a 400 and an error code",
		async ({ body }) => {
			const cookie = await signIn("owner@a.example");
			const response = await jsonRequest(
				"/api/tenants/tenant-a/clip-candidates/cand-a4",
				"PATCH",
				body,
				cookie,
			);
			expect(response.status).toBe(400);
			const error = (await readJson(response)).error as Json;
			expect(typeof error.code).toBe("string");
		},
	);

	it("does not reveal a candidate of another tenant and answers 404 for its URL", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await request(
			"/api/tenants/tenant-b/source-media/media-b1/clip-candidates",
			{},
			cookie,
		);
		expect(response.status).toBe(404);
		const patched = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-b9",
			"PATCH",
			{ action: "exclude" },
			cookie,
		);
		expect(patched.status).toBe(404);
	});
});

describe("subtitle lines and checks (criteria 9 and 14)", () => {
	it("replaces the lines of a subtitle draft and returns them in order", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
			"PUT",
			{
				lines: [
					{ startMs: 0, endMs: 1000, text: "One" },
					{ startMs: 1000, endMs: 2000, text: "Two" },
				],
			},
			cookie,
		);
		expect(response.status).toBe(200);
		const view = await readJson(
			await request(
				"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
				{},
				cookie,
			),
		);
		const lines = view.lines as Json[];
		expect(lines.map((line) => line.text)).toEqual(["One", "Two"]);
	});

	it("refuses overlapping or empty subtitle lines with an error code", async () => {
		const cookie = await signIn("owner@a.example");
		const overlap = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
			"PUT",
			{
				lines: [
					{ startMs: 0, endMs: 1500, text: "A" },
					{ startMs: 1000, endMs: 2000, text: "B" },
				],
			},
			cookie,
		);
		expect(overlap.status).toBe(400);
		const empty = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a4/subtitles",
			"PUT",
			{ lines: [{ startMs: 0, endMs: 1000, text: "" }] },
			cookie,
		);
		expect(empty.status).toBe(400);
	});

	it("checks a candidate against the style guide with one row per item and an undecided row for a missing rule", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a1/checks",
			"POST",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const body = await readJson(response);
		const items = body.items as Json[];
		expect(items.map((item) => (item.check as Json).itemCode)).toEqual(
			itemCodes,
		);
		const duration = items[0] as Json;
		expect((duration.check as Json).verdict).toBe("match");
		const chars = items[2] as Json;
		expect((chars.check as Json).verdict).toBe("undecided");
		expect(chars.rule).toBeNull();
	});

	it("marks a candidate longer than the duration limit as a fix", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a3/checks",
			"POST",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const items = (await readJson(response)).items as Json[];
		expect(((items[0] as Json).check as Json).verdict).toBe("fix");
	});

	it("returns all three items as undecided with no rule when the style guide has no rules", async () => {
		await statement(
			env.DB,
			"INSERT INTO style_guides (id, tenant_id, name, updated_at, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?)",
			["sg-empty", "tenant-a", "Empty style", registeredAt, "tu-owner"],
		).run();
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/clip-candidates/cand-a2/checks",
			"POST",
			{ styleGuideId: "sg-empty" },
			cookie,
		);
		expect(response.status).toBe(200);
		const items = (await readJson(response)).items as Json[];
		expect(items.map((item) => (item.check as Json).itemCode)).toEqual(
			itemCodes,
		);
		expect(items.map((item) => (item.check as Json).verdict)).toEqual([
			"undecided",
			"undecided",
			"undecided",
		]);
		expect(items.every((item) => item.rule === null)).toBe(true);
	});

	it("reads back the latest check run with the style guide name", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await request(
			"/api/tenants/tenant-a/clip-candidates/cand-a1/checks",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const body = await readJson(response);
		expect(body.styleGuide).toMatchObject({ id: "sg-a", name: "Shared style" });
	});

	it("answers 409 style_guide_missing when a check runs without a style guide, and null on read", async () => {
		const cookie = await signIn("owner@c.example");
		const run = await jsonRequest(
			"/api/tenants/tenant-c/clip-candidates/cand-c1/checks",
			"POST",
			{},
			cookie,
		);
		expect(run.status).toBe(409);
		expect(((await readJson(run)).error as Json).code).toBe(
			"style_guide_missing",
		);
		const read = await request(
			"/api/tenants/tenant-c/clip-candidates/cand-c1/checks",
			{},
			cookie,
		);
		expect(read.status).toBe(200);
		expect((await readJson(read)).styleGuide).toBeNull();
	});
});

describe("exports (criterion 10)", () => {
	it("writes an SRT for several candidates with each later candidate shifted by the earlier lengths", async () => {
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
			`/api/tenants/tenant-a/exports/${job.id as string}`,
			{},
			cookie,
		);
		expect(file.status).toBe(200);
		const srt = (await file.text()).replace(/\r\n/g, "\n");
		expect(srt.trim()).toBe(
			"1\n00:00:00,000 --> 00:00:02,000\nHello\n\n2\n00:00:02,000 --> 00:00:04,000\nWorld\n\n3\n00:01:00,000 --> 00:01:01,500\nThanks",
		);
	});

	it("refuses an SRT that includes a candidate without subtitle lines with 409 subtitle_lines_missing", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{ format: "srt", clipCandidateIds: ["cand-a1", "cand-a3"] },
			cookie,
		);
		expect(response.status).toBe(409);
		expect(((await readJson(response)).error as Json).code).toBe(
			"subtitle_lines_missing",
		);
	});

	it("writes a CSV whose formula-like cell is prefixed so that it is not evaluated", async () => {
		const cookie = await signIn("owner@a.example");
		const created = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{ format: "csv", clipCandidateIds: ["cand-a2"] },
			cookie,
		);
		expect([200, 201]).toContain(created.status);
		const job = await readJson(created);
		expect(job.fileName).toBe("Closing.csv");
		const text = await (
			await request(
				`/api/tenants/tenant-a/exports/${job.id as string}`,
				{},
				cookie,
			)
		).text();
		expect(text).toContain("'=1+1");
		expect(text).not.toMatch(/(^|,)=1\+1/m);
	});

	it("lists the export history with the file name", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await request("/api/tenants/tenant-a/exports", {}, cookie);
		expect(response.status).toBe(200);
		expect(await response.text()).toContain("Opening ほか 1 件.srt");
	});

	it("refuses an export to a user without the export execute permission with 403", async () => {
		const cookie = await signIn("editor@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{ format: "srt", clipCandidateIds: ["cand-a1"] },
			cookie,
		);
		expect(response.status).toBe(403);
	});

	it("refuses an export that contains a candidate the user cannot see", async () => {
		const cookie = await signIn("editor@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/exports",
			"POST",
			{ format: "csv", clipCandidateIds: ["cand-a2"] },
			cookie,
		);
		expect(response.status).not.toBe(200);
		expect(response.status).not.toBe(201);
	});
});

describe("dashboard and failures (criteria 12 and 14)", () => {
	it("shows the four counts that the dashboard cards need", async () => {
		const cookie = await signIn("owner@d.example");
		const response = await request(
			"/api/tenants/tenant-d/dashboard",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const body = await readJson(response);
		expect(body).toMatchObject({
			proposedClipCandidateCount: 2,
			fixCheckCount: 1,
			failedSourceMediaCount: 1,
			failedExportCount: 1,
		});
	});

	it("keeps a failed source media with its reason so that it can be shown and rerun", async () => {
		const cookie = await signIn("owner@d.example");
		const response = await request(
			"/api/tenants/tenant-d/source-media",
			{},
			cookie,
		);
		expect(response.status).toBe(200);
		const failed = listOf(await readJson(response)).find(
			(item) => item.id === "media-d2",
		);
		expect(failed?.processingState).toEqual({
			kind: "failed",
			reason: "model output invalid",
		});
	});

	it("denies the candidates of a media to a user without the media permission", async () => {
		const cookie = await signIn("viewer@a.example");
		const response = await request(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			{},
			cookie,
		);
		expect(response.status).toBe(403);
	});

	it("shows only the media the own scope allows and refuses the rest", async () => {
		const cookie = await signIn("editor@a.example");
		const own = await request(
			"/api/tenants/tenant-a/source-media/media-a2/clip-candidates",
			{},
			cookie,
		);
		expect(own.status).toBe(200);
		expect(listOf(await readJson(own)).map((item) => item.id)).toEqual([
			"cand-b1",
		]);
		const others = await request(
			"/api/tenants/tenant-a/source-media/media-a1/clip-candidates",
			{},
			cookie,
		);
		expect(others.status).not.toBe(200);
	});
});

type FakeSetup = ReturnType<typeof createClipFakes>;
type FakeTranscriptionOutcome = ReturnType<typeof okSegments>;

const fakeMediaId = "media-a";
const fakeDurationSeconds = 60;

const processingMedia = (fakes: FakeSetup): void => {
	fakes.state.media.set(
		fakeMediaId,
		mediaFixture({
			durationSeconds: fakeDurationSeconds,
			processingState: { kind: "processing" },
		}),
	);
	for (const chunk of completeChunks(fakeMediaId, fakeDurationSeconds)) {
		fakes.state.chunks.set(`${fakeMediaId}/${chunk.chunkIndex}`, chunk);
	}
};

const fakeDependencies = (
	fakes: FakeSetup,
	transcription: FakeTranscription,
	generator: FakeCandidateGenerator,
) => ({
	sourceMedia: fakes.sourceMedia,
	tenantUserOrganizations: fakes.tenantUserOrganizations,
	audioChunks: fakes.audioChunks,
	transcriptSegments: fakes.transcriptSegments,
	clipCandidates: fakes.clipCandidates,
	generationWindows: fakes.generationWindows,
	transcription,
	candidateGenerator: generator,
	queue: fakes.queue,
});

const runProcessingToEnd = async (
	fakes: FakeSetup,
	transcription: FakeTranscription,
	generator: FakeCandidateGenerator,
): Promise<void> => {
	for (let step = 0; step < 20; step += 1) {
		const current = fakes.state.media.get(fakeMediaId);
		if (current?.processingState.kind !== "processing") return;
		await continueTranscription(
			fakeDependencies(fakes, transcription, generator),
			{ tenantId: fixtureTenantId, sourceMediaId: fakeMediaId },
		);
	}
};

const validProposals = () =>
	succeed([
		{ startSeconds: 5, endSeconds: 20, title: "Kept", reason: "valid" },
		{ startSeconds: 30, endSeconds: 45, title: "Second", reason: "second" },
	]);

describe("criterion 8", () => {
	it("turns a transcribed source media into candidates that each have start, end, title and reason", async () => {
		const fakes = createClipFakes();
		processingMedia(fakes);
		await runProcessingToEnd(
			fakes,
			new FakeTranscription(() => okSegments([0, 1000, "hello"])),
			new FakeCandidateGenerator(validProposals),
		);
		const candidates = [...fakes.state.candidates.values()];
		expect(candidates).toHaveLength(2);
		for (const candidate of candidates) {
			expect(typeof candidate.id).toBe("string");
			expect(candidate.sourceMediaId).toBe(fakeMediaId);
			expect(typeof candidate.startSeconds).toBe("number");
			expect(typeof candidate.endSeconds).toBe("number");
			expect(candidate.endSeconds).toBeGreaterThan(candidate.startSeconds);
			expect(candidate.title.trim().length).toBeGreaterThan(0);
			expect(candidate.reason.trim().length).toBeGreaterThan(0);
		}
		expect(candidates).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					startSeconds: 5,
					endSeconds: 20,
					title: "Kept",
					reason: "valid",
				}),
			]),
		);
	});

	it("adopts a candidate of the run", async () => {
		const fakes = createClipFakes();
		processingMedia(fakes);
		await runProcessingToEnd(
			fakes,
			new FakeTranscription(() => okSegments([0, 1000, "hello"])),
			new FakeCandidateGenerator(validProposals),
		);
		const target = [...fakes.state.candidates.values()].find(
			(candidate) => candidate.title === "Kept",
		);
		expect(target).toBeDefined();
		const result = await updateClipCandidate(fakes, {
			actor: fullClipActor(),
			tenantId: fixtureTenantId,
			clipCandidateId: target?.id ?? "",
			update: { action: "adopt" },
		});
		expect(result.ok).toBe(true);
		expect(fakes.state.candidates.get(target?.id ?? "")?.status).toBe(
			"adopted",
		);
	});

	it("excludes a candidate of the run", async () => {
		const fakes = createClipFakes();
		processingMedia(fakes);
		await runProcessingToEnd(
			fakes,
			new FakeTranscription(() => okSegments([0, 1000, "hello"])),
			new FakeCandidateGenerator(validProposals),
		);
		const target = [...fakes.state.candidates.values()].find(
			(candidate) => candidate.title === "Second",
		);
		expect(target).toBeDefined();
		const result = await updateClipCandidate(fakes, {
			actor: fullClipActor(),
			tenantId: fixtureTenantId,
			clipCandidateId: target?.id ?? "",
			update: { action: "exclude" },
		});
		expect(result.ok).toBe(true);
		expect(fakes.state.candidates.get(target?.id ?? "")?.status).toBe(
			"excluded",
		);
	});

	it("corrects the start and end of a candidate", async () => {
		const fakes = createClipFakes();
		processingMedia(fakes);
		await runProcessingToEnd(
			fakes,
			new FakeTranscription(() => okSegments([0, 1000, "hello"])),
			new FakeCandidateGenerator(validProposals),
		);
		const target = [...fakes.state.candidates.values()].find(
			(candidate) => candidate.title === "Kept",
		);
		expect(target).toBeDefined();
		const result = await updateClipCandidate(fakes, {
			actor: fullClipActor(),
			tenantId: fixtureTenantId,
			clipCandidateId: target?.id ?? "",
			update: { action: "revise", startSeconds: 8, endSeconds: 18 },
		});
		expect(result.ok).toBe(true);
		expect(fakes.state.candidates.get(target?.id ?? "")).toMatchObject({
			startSeconds: 8,
			endSeconds: 18,
		});
	});
});

describe("criterion 14", () => {
	it.each([
		{
			name: "transcription service failure",
			transcription: fail({ reason: "service_failed" as const }),
			generator: validProposals(),
		},
		{
			name: "transcription usage limit",
			transcription: fail({ reason: "limit_reached" as const }),
			generator: validProposals(),
		},
	])(
		"sets the media to failed with a reason on $name",
		async ({ transcription, generator }) => {
			const fakes = createClipFakes();
			processingMedia(fakes);
			await runProcessingToEnd(
				fakes,
				new FakeTranscription(() => transcription as FakeTranscriptionOutcome),
				new FakeCandidateGenerator(() => generator),
			);
			const state = fakes.state.media.get(fakeMediaId)?.processingState;
			expect(state?.kind).toBe("failed");
			expect(typeof (state as { reason?: unknown } | undefined)?.reason).toBe(
				"string",
			);
			expect(
				(state as { reason: string } | undefined)?.reason.trim().length,
			).toBeGreaterThan(0);
		},
	);

	it.each([
		{
			name: "candidate generation service failure",
			generator: fail({ reason: "service_failed" as const }),
		},
		{
			name: "candidate generation usage limit",
			generator: fail({ reason: "limit_reached" as const }),
		},
	])(
		"sets the media to failed with a reason on $name",
		async ({ generator }) => {
			const fakes = createClipFakes();
			processingMedia(fakes);
			await runProcessingToEnd(
				fakes,
				new FakeTranscription(() => okSegments([0, 1000, "hello"])),
				new FakeCandidateGenerator(() => generator),
			);
			const state = fakes.state.media.get(fakeMediaId)?.processingState;
			expect(state?.kind).toBe("failed");
			expect(
				(state as { reason: string } | undefined)?.reason.trim().length,
			).toBeGreaterThan(0);
		},
	);

	// Spec comment 8247335995: `POST source-media/{id}/clip-candidates` creates the
	// candidates of a media whose transcription has finished; candidates are a
	// separate step after the transcription rerun reaches completed.
	it("runs a failed media again and produces candidates after the AI recovers", async () => {
		const fakes = createClipFakes();
		processingMedia(fakes);
		let transcriptionOutcome: FakeTranscriptionOutcome = fail({
			reason: "service_failed" as const,
		});
		const transcription = new FakeTranscription(() => transcriptionOutcome);
		const generator = new FakeCandidateGenerator(validProposals);
		await runProcessingToEnd(fakes, transcription, generator);
		expect(fakes.state.media.get(fakeMediaId)?.processingState.kind).toBe(
			"failed",
		);

		transcriptionOutcome = okSegments([0, 1000, "hello"]);
		const restarted = await startTranscription(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				audioChunks: fakes.audioChunks,
				queue: fakes.queue,
			},
			{
				actor: fullClipActor(),
				tenantId: fixtureTenantId,
				sourceMediaId: fakeMediaId,
			},
		);
		expect(restarted.ok).toBe(true);
		expect(fakes.state.media.get(fakeMediaId)?.processingState.kind).toBe(
			"processing",
		);

		await runProcessingToEnd(fakes, transcription, generator);
		expect(fakes.state.media.get(fakeMediaId)?.processingState.kind).not.toBe(
			"failed",
		);

		const candidateRun = await startClipCandidateGeneration(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				clipCandidates: fakes.clipCandidates,
				queue: fakes.queue,
			},
			{
				actor: fullClipActor(),
				tenantId: fixtureTenantId,
				sourceMediaId: fakeMediaId,
			},
		);
		expect(candidateRun.ok).toBe(true);
		await runProcessingToEnd(fakes, transcription, generator);
		expect(fakes.state.candidates.size).toBe(2);
	});
});

describe("criterion 8 (API)", () => {
	beforeAll(async () => {
		await media(env.DB, {
			id: "media-api-running",
			tenantId: "tenant-a",
			registeredBy: "tu-owner",
			duration: 120,
			state: '{"kind":"processing","stage":"candidates"}',
		});
		await media(env.DB, {
			id: "media-api-existing",
			tenantId: "tenant-a",
			registeredBy: "tu-owner",
			duration: 120,
			state: '{"kind":"completed"}',
		});
		await candidate(env.DB, {
			id: "cand-api-existing",
			tenantId: "tenant-a",
			mediaId: "media-api-existing",
			start: 10,
			end: 40,
			title: "Existing",
			reason: "Already proposed",
			status: "proposed",
		});
	});

	it("answers 409 when the candidate run of the media is in progress", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/source-media/media-api-running/clip-candidates",
			"POST",
			{},
			cookie,
		);
		expect(response.status).toBe(409);
	});

	it("answers 409 when candidates already exist for the media", async () => {
		const cookie = await signIn("owner@a.example");
		const response = await jsonRequest(
			"/api/tenants/tenant-a/source-media/media-api-existing/clip-candidates",
			"POST",
			{},
			cookie,
		);
		expect(response.status).toBe(409);
	});
});
