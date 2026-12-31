import { describe, expect, it } from "vitest";
import {
	actorWith,
	createClipFakes,
	fullClipActor,
	grantFor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
import type { StaleProcessingRepository } from "../adapter-interface/repository/StaleProcessingRepository";
import { getTranscript } from "./getTranscript";
import { startTranscription } from "./startTranscription";
import {
	CLIP_STALE_PROCESSING_MS,
	CLIP_STALE_REASON,
	expireStaleMedia,
	failStaleProcessing,
	isStaleProcessing,
} from "./staleProcessing";

const now = "2026-03-01T12:00:00.000Z";
const queuedAgo = (ms: number) => new Date(Date.parse(now) - ms).toISOString();

describe("stale processing rule", () => {
	it("treats processing without progress for longer than the limit as stale", () => {
		expect(
			isStaleProcessing(
				{
					kind: "processing",
					queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS + 1),
				},
				now,
			),
		).toBe(true);
		expect(
			isStaleProcessing(
				{
					kind: "processing",
					queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS - 1000),
				},
				now,
			),
		).toBe(false);
		expect(isStaleProcessing({ kind: "processing" }, now)).toBe(false);
		expect(isStaleProcessing({ kind: "completed" }, now)).toBe(false);
	});

	it("marks a stale media failed with the reason and leaves a fresh one unchanged", () => {
		const stale = mediaFixture({
			processingState: {
				kind: "processing",
				queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS + 1),
			},
		});
		expect(expireStaleMedia(stale, now).processingState).toEqual({
			kind: "failed",
			reason: CLIP_STALE_REASON,
			reasonCode: "stale",
		});
		const fresh = mediaFixture({
			processingState: { kind: "processing", queuedAt: queuedAgo(1000) },
		});
		expect(expireStaleMedia(fresh, now)).toBe(fresh);
	});
});

describe("stale processing through the use cases", () => {
	it("restarts a stale media when the user runs it again", async () => {
		const fakes = createClipFakes();
		const media = mediaFixture({
			durationSeconds: 60,
			processingState: {
				kind: "processing",
				queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS + 1),
			},
		});
		fakes.state.media.set(media.id, media);
		for (const chunk of [
			{
				tenantId,
				sourceMediaId: media.id,
				chunkIndex: 0,
				fileKey: `${media.fileKey}.derived/audio/0.wav`,
				startMs: 0,
				durationMs: 60_000,
				status: { kind: "completed" as const },
			},
		]) {
			fakes.state.chunks.set(`${media.id}/${chunk.chunkIndex}`, chunk);
		}
		const result = await startTranscription(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				audioChunks: fakes.audioChunks,
				queue: fakes.queue,
			},
			{ actor: fullClipActor(), tenantId, sourceMediaId: media.id, now },
		);
		expect(result.ok && result.value.processingState).toEqual({
			kind: "processing",
			queuedAt: now,
			stage: "transcript",
		});
		expect(fakes.state.queue).toHaveLength(1);
	});

	it("reports a stale transcript as failed and stores that state", async () => {
		const fakes = createClipFakes();
		const media = mediaFixture({
			processingState: {
				kind: "processing",
				queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS + 1),
			},
		});
		fakes.state.media.set(media.id, media);
		const result = await getTranscript(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				transcriptSegments: fakes.transcriptSegments,
			},
			{ actor: fullClipActor(), tenantId, sourceMediaId: media.id, now },
		);
		expect(result.ok && result.value.processingState).toEqual({
			kind: "failed",
			reason: CLIP_STALE_REASON,
			reasonCode: "stale",
		});
		expect(fakes.state.media.get(media.id)?.processingState).toEqual({
			kind: "failed",
			reason: CLIP_STALE_REASON,
			reasonCode: "stale",
		});
	});

	it("fails only the stale media found by the daily sweep", async () => {
		const fakes = createClipFakes();
		const stale = mediaFixture({
			id: "media-stale",
			processingState: {
				kind: "processing",
				queuedAt: queuedAgo(CLIP_STALE_PROCESSING_MS + 1),
			},
		});
		const fresh = mediaFixture({
			id: "media-fresh",
			processingState: { kind: "processing", queuedAt: queuedAgo(1000) },
		});
		fakes.state.media.set(stale.id, stale);
		fakes.state.media.set(fresh.id, fresh);
		const finder: StaleProcessingRepository = {
			findStaleProcessing: async (cutoff) => {
				expect(cutoff < queuedAgo(CLIP_STALE_PROCESSING_MS - 1)).toBe(true);
				return [{ tenantId, sourceMediaId: stale.id }];
			},
		};
		const result = await failStaleProcessing(
			{ sourceMedia: fakes.sourceMedia, stale: finder },
			{ now },
		);
		expect(result).toEqual({
			ok: true,
			value: { failedSourceMediaIds: [stale.id] },
		});
		expect(fakes.state.media.get(fresh.id)?.processingState.kind).toBe(
			"processing",
		);
	});

	it("keeps refusing an actor without the view permission", async () => {
		const fakes = createClipFakes();
		const media = mediaFixture();
		fakes.state.media.set(media.id, media);
		const result = await getTranscript(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				transcriptSegments: fakes.transcriptSegments,
			},
			{
				actor: actorWith([grantFor("export", ["view"])]),
				tenantId,
				sourceMediaId: media.id,
				now,
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});
