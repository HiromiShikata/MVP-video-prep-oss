import { readFileSync } from "node:fs";
import { getPlatformProxy } from "wrangler";
import type { WorkerEnv } from "../../../worker/env";

export const applyMigrations = async (
	db: D1Database,
	files: readonly string[],
): Promise<void> => {
	for (const file of files) {
		const sql = readFileSync(
			new URL(`../../../../migrations/${file}`, import.meta.url),
			"utf8",
		);
		const statements = sql
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean)
			.map((statement) => db.prepare(statement));
		// One batch per file: each D1 round trip is slow on a loaded host.
		await db.batch(statements);
	}
};

export const openLocalEnv = async (): Promise<{
	env: Omit<WorkerEnv, "CLIP_QUEUE">;
	dispose: () => Promise<void>;
}> => {
	const proxy = await getPlatformProxy({
		persist: false,
		remoteBindings: false,
	});
	const raw = proxy.env as Record<string, unknown>;
	const db = raw.DB as D1Database;
	const media = raw.MEDIA as R2Bucket;
	const ai = raw.AI as Ai;
	await applyMigrations(db, [
		"0001_identity.sql",
		"0002_user_organization_import.sql",
		"0003_style_guides_and_source_media.sql",
		"0004_clips_transcripts_exports.sql",
		"0005_clip_check_runs.sql",
		"0006_clip_export_candidates.sql",
		"0007_clip_export_file_name.sql",
		"0008_style_guide_reference_video_file_name.sql",
		"0020_sign_in_attempts.sql",
		"0021_transcription_daily_usage.sql",
	]);
	return { env: { DB: db, MEDIA: media, AI: ai }, dispose: proxy.dispose };
};

// Empties every table in one batch and removes every object from the bucket; the schema stays in place.
export const emptyLocalEnv = async (
	raw: Record<string, unknown>,
): Promise<void> => {
	const db = raw.DB as D1Database;
	const media = raw.MEDIA as R2Bucket;
	const tables = await db
		.prepare(
			"SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'",
		)
		.all<{ name: string }>();
	if (tables.results.length > 0) {
		await db.batch(
			tables.results.map(({ name }) => db.prepare(`DELETE FROM "${name}"`)),
		);
	}
	let cursor: string | undefined;
	do {
		const listed = await media.list({ cursor });
		if (listed.objects.length > 0) {
			await media.delete(listed.objects.map((object) => object.key));
		}
		cursor = listed.truncated ? listed.cursor : undefined;
	} while (cursor !== undefined);
};
