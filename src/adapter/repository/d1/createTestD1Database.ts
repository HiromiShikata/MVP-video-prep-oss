import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Miniflare } from "miniflare";

export type TestD1Database = {
	db: D1Database;
	dispose: () => Promise<void>;
};

const migrationsDirectory = join(process.cwd(), "migrations");

// Creates a local D1 database in Miniflare and applies every migration in order.
export const createTestD1Database = async (): Promise<TestD1Database> => {
	const miniflare = new Miniflare({
		modules: true,
		script: "export default {}",
		d1Databases: ["DB"],
	});
	const db = await miniflare.getD1Database("DB");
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
	for (const file of migrationFiles) {
		const statements = readFileSync(join(migrationsDirectory, file), "utf8")
			.split(";\n")
			.map((statement) => statement.trim())
			.filter((statement) => statement !== "");
		await db.batch(statements.map((statement) => db.prepare(statement)));
	}
	return { db, dispose: () => miniflare.dispose() };
};
