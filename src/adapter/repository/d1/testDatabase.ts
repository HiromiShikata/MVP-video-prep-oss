import { readFileSync } from "node:fs";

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
