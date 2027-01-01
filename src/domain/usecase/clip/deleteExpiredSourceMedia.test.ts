import { describe, expect, it } from "vitest";
import { deleteExpiredSourceMedia } from "./deleteExpiredSourceMedia";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { ProcessingState } from "../../entity/processingState";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { SourceMediaDataRepository } from "../adapter-interface/repository/SourceMediaDataRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";

const expiredMedia = (
	id: string,
	processingState: ProcessingState,
): SourceMedia => ({
	id,
	tenantId: "tenant-a",
	name: "Example Recording",
	fileKey: `tenants/tenant-a/source-media/${id}`,
	durationSeconds: 30,
	processingState,
	rightsConfirmedAt: "2026-01-01T00:00:00Z",
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00Z",
	retentionExpiresAt: "2026-02-01T00:00:00Z",
});

const makeDeps = (expired: readonly SourceMedia[]) => {
	const deletedFileKeys: string[] = [];
	const deletedRowMediaIds: string[] = [];
	const deletedMediaIds: string[] = [];
	const sourceMedia = {
		findExpired: async () => expired,
		delete: async (sourceMediaId: string) => {
			deletedMediaIds.push(sourceMediaId);
		},
	} satisfies Pick<SourceMediaRepository, "findExpired" | "delete">;
	const mediaData = {
		listStoredFileKeys: async () => [],
		deleteStoredRows: async (_tenantId: string, sourceMediaId: string) => {
			deletedRowMediaIds.push(sourceMediaId);
		},
	} satisfies SourceMediaDataRepository;
	const files = {
		delete: async (fileKey: string) => {
			deletedFileKeys.push(fileKey);
		},
	} satisfies Pick<FileStorage, "delete">;
	return {
		deps: { sourceMedia, mediaData, files },
		deletedFileKeys,
		deletedRowMediaIds,
		deletedMediaIds,
	};
};

const now = "2026-03-01T00:00:00Z";

describe("deleteExpiredSourceMedia", () => {
	it("keeps expired media only while its processing is running, and deletes waiting, completed and failed expired media", async () => {
		const cases: readonly {
			name: string;
			processingState: ProcessingState;
			deleted: boolean;
		}[] = [
			{ name: "waiting", processingState: { kind: "waiting" }, deleted: true },
			{
				name: "processing",
				processingState: { kind: "processing", stage: "transcript" },
				deleted: false,
			},
			{
				name: "completed",
				processingState: { kind: "completed" },
				deleted: true,
			},
			{
				name: "failed",
				processingState: { kind: "failed", reason: "transcription failed" },
				deleted: true,
			},
		];
		for (const testCase of cases) {
			const media = expiredMedia(testCase.name, testCase.processingState);
			const made = makeDeps([media]);
			const result = await deleteExpiredSourceMedia(made.deps, { now });
			expect(result.ok).toBe(true);
			const expectedIds = testCase.deleted ? [media.id] : [];
			expect({
				state: testCase.name,
				deletedSourceMediaIds: result.ok
					? result.value.deletedSourceMediaIds
					: [],
				deletedFileKeys: made.deletedFileKeys,
				deletedRowMediaIds: made.deletedRowMediaIds,
				deletedMediaIds: made.deletedMediaIds,
			}).toEqual({
				state: testCase.name,
				deletedSourceMediaIds: expectedIds,
				deletedFileKeys: testCase.deleted ? [media.fileKey] : [],
				deletedRowMediaIds: expectedIds,
				deletedMediaIds: expectedIds,
			});
		}
	});

	it("deletes an expired media on a later run once its processing has finished", async () => {
		const waiting = expiredMedia("media-a", {
			kind: "processing",
			stage: "candidates",
		});
		const first = makeDeps([waiting]);
		const firstResult = await deleteExpiredSourceMedia(first.deps, { now });
		expect(firstResult.ok && firstResult.value.deletedSourceMediaIds).toEqual(
			[],
		);

		const finished = expiredMedia("media-a", { kind: "completed" });
		const second = makeDeps([finished]);
		const secondResult = await deleteExpiredSourceMedia(second.deps, { now });
		expect(secondResult.ok && secondResult.value.deletedSourceMediaIds).toEqual(
			["media-a"],
		);
	});
});
