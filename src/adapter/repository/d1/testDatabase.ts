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
		for (const statement of sql
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean)) {
			await db.prepare(statement).run();
		}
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
	]);
	return { env: { DB: db, MEDIA: media, AI: ai }, dispose: proxy.dispose };
};
