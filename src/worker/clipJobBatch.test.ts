import { describe, expect, it, vi } from "vitest";
import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";
import { CLIP_JOB_FAILED_REASON } from "../domain/usecase/clip/failClipJob";
import {
	createClipFakes,
	mediaFixture,
	tenantId,
} from "../../tests/support/clipTestDoubles";
import { handleClipJobBatch } from "./index";
import { CLIP_QUEUE_MAX_RETRIES } from "./clipQueueRetries";
import type { WorkerEnv } from "./env";
import type { ClipDependencies } from "./clipDependencies";

const body: ClipJobMessage = {
	kind: "continue",
	tenantId,
	sourceMediaId: "media-a",
};

const messageWith = (attempts: number) => {
	const outcome = { acked: false, retried: false };
	const message = {
		body,
		attempts,
		ack: () => {
			outcome.acked = true;
		},
		retry: () => {
			outcome.retried = true;
		},
	};
	return { message, outcome };
};

const failingDependencies = (
	fakes: ReturnType<typeof createClipFakes>,
): ClipDependencies =>
	({
		...fakes,
		audioChunks: {
			...fakes.audioChunks,
			findAll: () => Promise.reject(new Error("store unavailable")),
		},
	}) as unknown as ClipDependencies;

const runBatch = async (
	attempts: number,
	fakes: ReturnType<typeof createClipFakes>,
) => {
	const { message, outcome } = messageWith(attempts);
	vi.spyOn(console, "error").mockImplementation(() => undefined);
	await handleClipJobBatch(
		{ messages: [message] } as never,
		{} as WorkerEnv,
		() => failingDependencies(fakes),
	);
	return outcome;
};

describe("clip job batch failures", () => {
	it("retries a failed step while deliveries remain", async () => {
		const fakes = createClipFakes();
		fakes.state.media.set(
			"media-a",
			mediaFixture({ processingState: { kind: "processing" } }),
		);
		const outcome = await runBatch(1, fakes);
		expect(outcome).toEqual({ acked: false, retried: true });
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "processing",
		});
	});

	it("moves the media to failed with a reason on the last delivery, and acks", async () => {
		const fakes = createClipFakes();
		fakes.state.media.set(
			"media-a",
			mediaFixture({ processingState: { kind: "processing" } }),
		);
		const outcome = await runBatch(CLIP_QUEUE_MAX_RETRIES + 1, fakes);
		expect(outcome).toEqual({ acked: true, retried: false });
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "failed",
			reason: CLIP_JOB_FAILED_REASON,
			reasonCode: "job_failed",
		});
	});
	it("retries and logs when the media cannot be moved to failed on the last delivery", async () => {
		const fakes = createClipFakes();
		fakes.state.media.set(
			"media-a",
			mediaFixture({ processingState: { kind: "processing" } }),
		);
		const { message, outcome } = messageWith(CLIP_QUEUE_MAX_RETRIES + 1);
		const logged = vi
			.spyOn(console, "error")
			.mockImplementation(() => undefined);
		const unrecordable = {
			...fakes,
			audioChunks: {
				...fakes.audioChunks,
				findAll: () => Promise.reject(new Error("store unavailable")),
			},
			sourceMedia: {
				...fakes.sourceMedia,
				findById: () => Promise.reject(new Error("store unavailable")),
			},
		} as unknown as ClipDependencies;
		await handleClipJobBatch(
			{ messages: [message] } as never,
			{} as WorkerEnv,
			() => unrecordable,
		);
		expect(outcome).toEqual({ acked: false, retried: true });
		expect(logged).toHaveBeenCalledWith(
			"clip job failure could not be recorded",
			{
				sourceMediaId: "media-a",
			},
		);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "processing",
		});
	});
});
