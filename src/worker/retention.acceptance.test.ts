import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Env } from "./env";
import worker from "./index";

const persistDirectory = mkdtempSync(
	join(tmpdir(), "stylecut-retention-acceptance-"),
);
const expiredAt = "2026-06-01T00:00:00.000Z";
const longRetention = "2099-01-01T00:00:00.000Z";
const tenantId = "tenant-r";
const deletedObjectKeys = [
	"tenant-r/media-exp-done/video.mp4",
	"tenant-r/media-exp-waiting/video.mp4",
	"tenant-r/media-exp-failed/video.mp4",
	"exports/job-exp.srt",
	"exports/job-mixed.srt",
];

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

const run = async (sql: string, values: unknown[]): Promise<void> => {
	await env.DB.prepare(sql)
		.bind(...values)
		.run();
};

const idsIn = async (sql: string, values: unknown[]): Promise<string[]> => {
	const result = await env.DB.prepare(sql)
		.bind(...values)
		.all<{ id: string }>();
	return result.results.map((row) => row.id);
};

const countIn = async (sql: string, values: unknown[]): Promise<number> => {
	const result = await env.DB.prepare(sql)
		.bind(...values)
		.all<{ count: number }>();
	return result.results[0]?.count ?? 0;
};

const seedMedia = async (
	id: string,
	retentionExpiresAt: string,
	processingStateJson: string,
): Promise<void> => {
	await run(
		"INSERT INTO source_media (id, tenant_id, name, file_key, duration_seconds, processing_state_json, rights_confirmed_at, registered_by_tenant_user_id, registered_at, retention_expires_at, content_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
		[
			id,
			tenantId,
			id,
			`${tenantId}/${id}/video.mp4`,
			100,
			processingStateJson,
			"2026-01-01T00:00:00.000Z",
			"tu-r",
			"2026-01-01T00:00:00.000Z",
			retentionExpiresAt,
			"video/mp4",
		],
	);
	await env.MEDIA.put(`${tenantId}/${id}/video.mp4`, new Uint8Array([1, 2, 3]));
};

const seedExport = async (
	id: string,
	candidateIds: string[],
	fileKey: string,
): Promise<void> => {
	await run(
		"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[
			id,
			tenantId,
			"media-live",
			JSON.stringify(candidateIds),
			"srt",
			'{"kind":"completed"}',
			fileKey,
		],
	);
	await run(
		"INSERT INTO clip_export_job_creations (tenant_id, export_job_id, created_at) VALUES (?, ?, ?)",
		[tenantId, id, "2026-01-01T00:00:00.000Z"],
	);
	await run(
		"INSERT INTO clip_export_job_names (tenant_id, export_job_id, file_name) VALUES (?, ?, ?)",
		[tenantId, id, `${id}.srt`],
	);
	await env.MEDIA.put(fileKey, new Uint8Array([4, 5, 6]));
};

const runScheduled = async (flag: string | undefined): Promise<void> => {
	const pending: Promise<unknown>[] = [];
	const context = {
		waitUntil: (promise: Promise<unknown>) => {
			pending.push(promise);
		},
		passThroughOnException: () => {},
	} as unknown as ExecutionContext;
	const scheduledEnv = {
		...env,
		RETENTION_DELETION_ENABLED: flag,
	} as unknown as Parameters<typeof worker.scheduled>[1];
	await worker.scheduled({} as ScheduledController, scheduledEnv, context);
	await Promise.all(pending);
};

const objectExists = async (key: string): Promise<boolean> =>
	(await env.MEDIA.get(key)) !== null;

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
	await run(
		"INSERT INTO tenants (id, name, status, source_media_retention_days, created_at) VALUES (?, ?, ?, ?, ?)",
		[tenantId, "Retention", "active", 30, "2026-01-01T00:00:00.000Z"],
	);
	await run(
		"INSERT INTO users (id, email, name, display_language, password_hash, account_kind) VALUES (?, ?, ?, ?, ?, ?)",
		["user-r", "owner@r.example", "Owner", "ja", null, "member"],
	);
	await run(
		"INSERT INTO tenant_users (id, tenant_id, user_id, status) VALUES (?, ?, ?, ?)",
		["tu-r", tenantId, "user-r", "active"],
	);

	await seedMedia("media-exp-done", expiredAt, '{"kind":"completed"}');
	await seedMedia("media-exp-waiting", expiredAt, '{"kind":"waiting"}');
	await seedMedia(
		"media-exp-failed",
		expiredAt,
		'{"kind":"failed","reason":"model output invalid"}',
	);
	await seedMedia(
		"media-exp-running",
		expiredAt,
		JSON.stringify({
			kind: "processing",
			queuedAt: new Date().toISOString(),
			stage: "transcript",
		}),
	);
	await seedMedia("media-live", longRetention, '{"kind":"completed"}');

	await run(
		"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		[
			"cand-exp-done",
			tenantId,
			"media-exp-done",
			0,
			10,
			"Expired",
			"Expired",
			"adopted",
		],
	);
	await run(
		"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
		["cand-live", tenantId, "media-live", 0, 10, "Live", "Live", "adopted"],
	);
	await run(
		"INSERT INTO clip_subtitle_drafts (id, tenant_id, clip_candidate_id, status) VALUES (?, ?, ?, ?)",
		["sd-exp", tenantId, "cand-exp-done", "draft"],
	);
	await run(
		"INSERT INTO clip_subtitle_lines (subtitle_draft_id, line_index, id, start_ms, end_ms, text) VALUES (?, ?, ?, ?, ?, ?)",
		["sd-exp", 0, "sl-exp", 0, 1000, "Expired line"],
	);
	await run(
		"INSERT INTO transcript_segments (tenant_id, source_media_id, chunk_index, segment_index, start_ms, end_ms, text) VALUES (?, ?, ?, ?, ?, ?, ?)",
		[tenantId, "media-exp-done", 0, 0, 0, 1000, "Expired words"],
	);

	await seedExport("job-exp", ["cand-exp-done"], "exports/job-exp.srt");
	await seedExport(
		"job-mixed",
		["cand-exp-done", "cand-live"],
		"exports/job-mixed.srt",
	);
	await seedExport("job-live", ["cand-live"], "exports/job-live.srt");
});

afterAll(async () => {
	if (disposePlatform !== undefined) await disposePlatform();
	rmSync(persistDirectory, { recursive: true, force: true });
});

describe("retention deletion schedule (criterion 11)", () => {
	it.each(["false", "", "TRUE", "1", "yes", undefined])(
		"deletes nothing when RETENTION_DELETION_ENABLED is %s",
		async (flag) => {
			await runScheduled(flag);
			expect(
				await idsIn("SELECT id FROM source_media WHERE tenant_id = ?", [
					tenantId,
				]),
			).toHaveLength(5);
			for (const key of deletedObjectKeys)
				expect(await objectExists(key)).toBe(true);
		},
	);

	it("deletes completed and failed expired media with their storage objects and keeps the media being processed", async () => {
		await runScheduled("true");

		const remaining = await idsIn(
			"SELECT id FROM source_media WHERE tenant_id = ?",
			[tenantId],
		);
		expect(remaining).not.toContain("media-exp-done");
		expect(remaining).not.toContain("media-exp-failed");
		expect(remaining).toContain("media-exp-running");
		expect(remaining).toContain("media-live");
		expect(await objectExists("tenant-r/media-exp-done/video.mp4")).toBe(false);
		expect(await objectExists("tenant-r/media-exp-failed/video.mp4")).toBe(
			false,
		);
		expect(await objectExists("tenant-r/media-exp-running/video.mp4")).toBe(
			true,
		);
		expect(await objectExists("tenant-r/media-live/video.mp4")).toBe(true);
	});

	it("deletes expired media whose processing never started, with its storage object", async () => {
		expect(
			await idsIn("SELECT id FROM source_media WHERE id = ?", [
				"media-exp-waiting",
			]),
		).toEqual([]);
		expect(await objectExists("tenant-r/media-exp-waiting/video.mp4")).toBe(
			false,
		);
	});

	it("removes the candidates, subtitles and transcript of expired media and keeps those of live media", async () => {
		expect(
			await idsIn("SELECT id FROM clip_candidates WHERE tenant_id = ?", [
				tenantId,
			]),
		).toEqual(["cand-live"]);
		expect(
			await countIn(
				"SELECT COUNT(*) AS count FROM clip_subtitle_lines WHERE subtitle_draft_id = ?",
				["sd-exp"],
			),
		).toBe(0);
		expect(
			await countIn(
				"SELECT COUNT(*) AS count FROM transcript_segments WHERE source_media_id = ?",
				["media-exp-done"],
			),
		).toBe(0);
	});

	it("removes every export that contains an expired candidate with its file and keeps the rest", async () => {
		expect(
			await idsIn("SELECT id FROM clip_export_jobs WHERE tenant_id = ?", [
				tenantId,
			]),
		).toEqual(["job-live"]);
		expect(await objectExists("exports/job-exp.srt")).toBe(false);
		expect(await objectExists("exports/job-mixed.srt")).toBe(false);
		expect(await objectExists("exports/job-live.srt")).toBe(true);
		expect(
			await countIn(
				"SELECT COUNT(*) AS count FROM clip_export_job_names WHERE export_job_id IN ('job-exp', 'job-mixed')",
				[],
			),
		).toBe(0);
	});
});
