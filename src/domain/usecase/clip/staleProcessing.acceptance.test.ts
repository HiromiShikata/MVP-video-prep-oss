import { describe, expect, it } from "vitest";
import type { ProcessingState } from "../../entity/processingState";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { StaleProcessingRepository } from "../adapter-interface/repository/StaleProcessingRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import { failStaleProcessing } from "./staleProcessing";

const now = "2027-01-01T12:00:00.000Z";

const mediaWith = (
	id: string,
	processingState: ProcessingState,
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
	retentionExpiresAt: "2036-01-01T00:00:00.000Z",
});

describe("stalled processing sweep acceptance", () => {
	it("fails only stalled work, preserves stage and reports the failed count", async () => {
		const staleTranscript = mediaWith("media-stale-transcript", {
			kind: "processing",
			queuedAt: "2027-01-01T11:29:59.999Z",
			stage: "transcript",
		});
		const staleCandidates = mediaWith("media-stale-candidates", {
			kind: "processing",
			queuedAt: "2027-01-01T11:29:59.999Z",
			stage: "candidates",
		});
		const recent = mediaWith("media-recent", {
			kind: "processing",
			queuedAt: "2027-01-01T11:59:59.999Z",
			stage: "transcript",
		});
		const completed = mediaWith("media-completed", { kind: "completed" });
		const media = new Map(
			[staleTranscript, staleCandidates, recent, completed].map((item) => [
				item.id,
				item,
			]),
		);
		const saved: SourceMedia[] = [];
		const sourceMedia: Pick<SourceMediaRepository, "findById" | "save"> = {
			findById: async (_tenantId, sourceMediaId) =>
				media.get(sourceMediaId) ?? null,
			save: async (sourceMediaItem) => {
				saved.push(sourceMediaItem);
				media.set(sourceMediaItem.id, sourceMediaItem);
			},
		};
		const stale: StaleProcessingRepository = {
			findStaleProcessing: async () => [
				{
					tenantId: staleTranscript.tenantId,
					sourceMediaId: staleTranscript.id,
				},
				{
					tenantId: staleCandidates.tenantId,
					sourceMediaId: staleCandidates.id,
				},
			],
		};

		const result = await failStaleProcessing({ sourceMedia, stale }, { now });

		expect(result).toEqual({
			ok: true,
			value: {
				failedSourceMediaIds: [staleTranscript.id, staleCandidates.id],
			},
		});
		expect(saved).toHaveLength(2);
		expect(media.get(staleTranscript.id)?.processingState).toMatchObject({
			kind: "failed",
			stage: "transcript",
		});
		expect(media.get(staleCandidates.id)?.processingState).toMatchObject({
			kind: "failed",
			stage: "candidates",
		});
		for (const sourceMediaId of [staleTranscript.id, staleCandidates.id]) {
			const state = media.get(sourceMediaId)?.processingState;
			expect(state?.kind).toBe("failed");
			if (state?.kind === "failed") {
				expect(state.reason.trim()).not.toBe("");
			}
		}
		expect(media.get(recent.id)?.processingState).toEqual(
			recent.processingState,
		);
		expect(media.get(completed.id)?.processingState).toEqual(
			completed.processingState,
		);
	});
});
