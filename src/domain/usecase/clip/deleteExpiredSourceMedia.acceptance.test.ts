import { describe, expect, it } from "vitest";
import type { ProcessingState } from "../../entity/processingState";
import type { SourceMedia } from "../../entity/sourceMedia";
import { deleteExpiredSourceMedia } from "./deleteExpiredSourceMedia";

const now = "2027-01-01T00:00:00.000Z";

const mediaWith = (
	id: string,
	processingState: ProcessingState,
	retentionExpiresAt: string,
): SourceMedia => ({
	id,
	tenantId: "tenant-a",
	name: `Media ${id}`,
	fileKey: `tenant-a/${id}/video.mp4`,
	durationSeconds: 120,
	processingState,
	rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
	registeredByTenantUserId: "tenant-user-a",
	registeredAt: "2026-01-01T00:00:00.000Z",
	retentionExpiresAt,
});

const createHarness = (
	media: readonly SourceMedia[],
	failingFileKeys: readonly string[] = [],
) => {
	const deleted = {
		sourceMedia: [] as string[],
		files: [] as string[],
		rows: [] as string[],
	};
	const deps = {
		sourceMedia: {
			findExpired: async (at: string) =>
				media.filter((item) => item.retentionExpiresAt <= at),
			delete: async (sourceMediaId: string) => {
				deleted.sourceMedia.push(sourceMediaId);
			},
		},
		mediaData: {
			listStoredFileKeys: async (_tenantId: string, sourceMediaId: string) => [
				`tenant-a/${sourceMediaId}/frame-1.jpg`,
			],
			deleteStoredRows: async (_tenantId: string, sourceMediaId: string) => {
				deleted.rows.push(sourceMediaId);
			},
		},
		files: {
			delete: async (fileKey: string) => {
				if (failingFileKeys.includes(fileKey)) {
					throw new Error("storage unavailable");
				}
				deleted.files.push(fileKey);
			},
		},
	};
	return { deps, deleted };
};

const expired = "2026-12-31T00:00:00.000Z";

describe("deleteExpiredSourceMedia retention selection", () => {
	it.each([
		{
			name: "completed media past retention is deleted",
			processingState: { kind: "completed" } as ProcessingState,
			deleted: true,
		},
		{
			name: "failed media past retention is deleted",
			processingState: {
				kind: "failed",
				reason: "model output invalid",
			} as ProcessingState,
			deleted: true,
		},
		{
			name: "media registered but never started is deleted",
			processingState: { kind: "waiting" } as ProcessingState,
			deleted: true,
		},
		{
			name: "media with processing running is kept",
			processingState: {
				kind: "processing",
				queuedAt: "2026-12-31T12:00:00.000Z",
				stage: "transcript",
			} as ProcessingState,
			deleted: false,
		},
	])("$name", async ({ processingState, deleted: shouldDelete }) => {
		const { deps, deleted } = createHarness([
			mediaWith("media-1", processingState, expired),
		]);

		const result = await deleteExpiredSourceMedia(deps, { now });

		expect(result.ok).toBe(true);
		expect(deleted.sourceMedia).toEqual(shouldDelete ? ["media-1"] : []);
		expect(deleted.files).toEqual(
			shouldDelete
				? ["tenant-a/media-1/video.mp4", "tenant-a/media-1/frame-1.jpg"]
				: [],
		);
	});

	it("continues with other expired media when one file deletion fails and reports the failure", async () => {
		const { deps, deleted } = createHarness(
			[
				mediaWith("media-1", { kind: "completed" }, expired),
				mediaWith("media-2", { kind: "completed" }, expired),
			],
			["tenant-a/media-1/video.mp4"],
		);

		const result = await deleteExpiredSourceMedia(deps, { now });

		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.errors.map((error) => error.sourceMediaId)).toEqual([
			"media-1",
		]);
		expect(deleted.sourceMedia).toContain("media-2");
	});

	it("succeeds without deleting anything when no media is expired", async () => {
		const { deps, deleted } = createHarness([
			mediaWith("media-1", { kind: "completed" }, "2027-06-01T00:00:00.000Z"),
		]);

		const result = await deleteExpiredSourceMedia(deps, { now });

		expect(result.ok).toBe(true);
		expect(deleted.sourceMedia).toEqual([]);
		expect(deleted.files).toEqual([]);
	});
});
