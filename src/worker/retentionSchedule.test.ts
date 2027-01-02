import { describe, expect, it } from "vitest";
import { handleRetentionSchedule } from "./index";
import type { WorkerEnv } from "./env";

const untouchedDatabase = (): D1Database =>
	new Proxy({} as D1Database, {
		get() {
			throw new Error("the database was touched");
		},
	});

const envWith = (retentionDeletionEnabled: string | undefined): WorkerEnv => ({
	DB: untouchedDatabase(),
	MEDIA: {} as R2Bucket,
	AI: {} as Ai,
	CLIP_QUEUE: {} as WorkerEnv["CLIP_QUEUE"],
	RETENTION_DELETION_ENABLED: retentionDeletionEnabled,
});

describe("handleRetentionSchedule", () => {
	it.each([
		{ flag: undefined, deletes: false },
		{ flag: "", deletes: false },
		{ flag: "false", deletes: false },
		{ flag: "true", deletes: true },
	])(
		"with RETENTION_DELETION_ENABLED=$flag deletes expired media: $deletes",
		async ({ flag, deletes }) => {
			const run = handleRetentionSchedule(
				envWith(flag),
				"2027-01-01T00:00:00.000Z",
			);
			if (deletes) {
				await expect(run).rejects.toThrow();
			} else {
				await expect(run).resolves.toBeUndefined();
			}
		},
	);
});
