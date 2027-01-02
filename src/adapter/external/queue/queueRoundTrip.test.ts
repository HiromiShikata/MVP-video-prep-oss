import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { unstable_startWorker } from "wrangler";
import { tenantId } from "../../../../tests/support/clipTestDoubles";

const migrationFiles = [
	"0001_identity.sql",
	"0002_user_organization_import.sql",
	"0003_style_guides_and_source_media.sql",
	"0004_clips_transcripts_exports.sql",
	"0005_clip_check_runs.sql",
	"0006_clip_export_candidate_ids.sql",
	"0007_clip_export_creations.sql",
	"0008_clip_export_file_name.sql",
	"0009_style_guide_reference_video_file_name.sql",
	"0020_sign_in_attempts.sql",
	"0021_transcription_daily_usage.sql",
];
const mediaId = "media-a";
const stateDir = await mkdtemp(join(tmpdir(), "stylecut-queue-"));
const configPath = join(stateDir, "wrangler.toml");
const entry = new URL(
	"../../../../tests/workers/queueRoundTrip.worker.ts",
	import.meta.url,
).pathname;

await writeFile(
	configPath,
	[
		'name = "stylecut-queue-round-trip"',
		`main = "${entry}"`,
		'compatibility_date = "2026-01-01"',
		'compatibility_flags = ["nodejs_compat"]',
		"",
		"[[d1_databases]]",
		'binding = "DB"',
		'database_name = "stylecut"',
		'database_id = "00000000-0000-0000-0000-000000000000"',
		"",
		"[[r2_buckets]]",
		'binding = "MEDIA"',
		'bucket_name = "stylecut-media"',
		"",
		"[[queues.producers]]",
		'binding = "CLIP_QUEUE"',
		'queue = "stylecut-clip-jobs"',
		"",
		"[[queues.consumers]]",
		'queue = "stylecut-clip-jobs"',
		"max_retries = 3",
		"",
	].join("\n"),
);

afterAll(async () => {
	await rm(stateDir, { recursive: true, force: true });
});

const wavBytes = (): Uint8Array => {
	const bytes = new Uint8Array(128);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

const statementsOf = async (): Promise<string[]> => {
	const statements: string[] = [];
	for (const file of migrationFiles) {
		const sql = await readFile(
			new URL(`../../../../migrations/${file}`, import.meta.url),
			"utf8",
		);
		statements.push(
			...sql
				.split(";")
				.map((value) => value.trim())
				.filter(Boolean),
		);
	}
	statements.push(
		`INSERT INTO source_media (id, tenant_id, name, file_key, duration_seconds, processing_state_json, rights_confirmed_at, registered_by_tenant_user_id, registered_at, retention_expires_at) VALUES ('${mediaId}','${tenantId}','Recording','tenants/${tenantId}/source-media/${mediaId}/original',60,'{"kind":"waiting"}','2026-01-01T00:00:00.000Z','user-a','2026-01-01T00:00:00.000Z','2026-02-01T00:00:00.000Z')`,
	);
	return statements;
};

describe("clip queue round trip in the local Workers runtime", () => {
	it("moves a transcription step from the producer to the consumer and stores the result", async () => {
		const worker = await unstable_startWorker({
			config: configPath,
			dev: {
				server: { port: 0 },
				inspector: false,
				logLevel: "none",
			},
		});
		try {
			await worker.ready;
			const base = (await worker.url).toString();
			const call = (path: string, init?: RequestInit) =>
				worker.fetch(new URL(path, base), init as never);

			const seeded = await call("/__test/sql", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ statements: await statementsOf() }),
			});
			expect(seeded.status).toBe(200);

			const uploaded = await call(
				`/api/tenants/${tenantId}/source-media/${mediaId}/audio-chunks/0?startMs=0&durationMs=60000`,
				{ method: "POST", body: wavBytes() },
			);
			expect(uploaded.status).toBe(201);

			const started = await call(
				`/api/tenants/${tenantId}/source-media/${mediaId}/transcript`,
				{ method: "POST" },
			);
			expect(started.status).toBe(202);

			let finished: unknown = null;
			for (let attempt = 0; attempt < 120; attempt++) {
				const response = await call(
					`/api/tenants/${tenantId}/source-media/${mediaId}/transcript`,
				);
				const body = (await response.json()) as {
					processingState: { kind: string };
					segments: { total: number };
				};
				if (body.processingState.kind === "completed") {
					finished = body;
					break;
				}
				await new Promise((resolve) => setTimeout(resolve, 500));
			}
			expect(finished).toEqual({
				processingState: { kind: "completed" },
				segments: expect.objectContaining({ total: 1 }),
			});

			const requested = await call(
				`/api/tenants/${tenantId}/source-media/${mediaId}/clip-candidates`,
				{ method: "POST" },
			);
			expect(requested.status).toBe(202);
			for (let attempt = 0; attempt < 120; attempt++) {
				const response = await call(
					`/api/tenants/${tenantId}/source-media/${mediaId}/transcript`,
				);
				const body = (await response.json()) as {
					processingState: { kind: string };
				};
				if (body.processingState.kind === "completed") {
					break;
				}
				await new Promise((resolve) => setTimeout(resolve, 500));
			}
			const candidates = await call(
				`/api/tenants/${tenantId}/source-media/${mediaId}/clip-candidates`,
			);
			expect(await candidates.json()).toEqual({
				items: [expect.objectContaining({ title: "Opening" })],
				total: 1,
				sourceMedia: { id: mediaId, name: "Recording", durationSeconds: 60 },
			});
		} finally {
			await worker.dispose();
		}
	}, 180_000);
});
