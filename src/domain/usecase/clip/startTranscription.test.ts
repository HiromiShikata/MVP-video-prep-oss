import { describe, expect, it } from "vitest";
import { startTranscription } from "./startTranscription";
import {
	actorWith,
	completeChunks,
	createClipFakes,
	fullClipActor,
	grantFor,
	mediaFixture,
	ownerUserId,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";

const setup = (
	state: Parameters<typeof mediaFixture>[0] = {},
	withChunks = true,
) => {
	const fakes = createClipFakes();
	const media = mediaFixture({ durationSeconds: 600, ...state });
	fakes.state.media.set(media.id, media);
	if (withChunks) {
		for (const chunk of completeChunks(media.id, media.durationSeconds)) {
			fakes.state.chunks.set(`${media.id}/${chunk.chunkIndex}`, chunk);
		}
	}
	return fakes;
};

const run = (
	fakes: ReturnType<typeof createClipFakes>,
	actor: ReturnType<typeof fullClipActor>,
	tenant = tenantId,
) =>
	startTranscription(
		{
			sourceMedia: fakes.sourceMedia,
			tenantUserOrganizations: fakes.tenantUserOrganizations,
			audioChunks: fakes.audioChunks,
			queue: fakes.queue,
		},
		{ actor, tenantId: tenant, sourceMediaId: "media-a" },
	);

describe("startTranscription", () => {
	it("starts processing and enqueues a job", async () => {
		const fakes = setup();
		const result = await run(fakes, fullClipActor());
		expect(result.ok && result.value.processingState).toEqual({
			kind: "processing",
			queuedAt: expect.any(String),
			stage: "transcript",
		});
		expect(fakes.state.queue).toEqual([
			{ kind: "continue", tenantId, sourceMediaId: "media-a" },
		]);
	});

	it.each([
		{
			name: "refuses an actor without the register permission",
			actor: actorWith([grantFor("media", ["view"])]),
			tenant: tenantId,
			reason: "forbidden",
		},
		{
			name: "refuses a user with own scope who did not register the media",
			actor: actorWith([grantFor("media", ["register"], "own")], "user-b"),
			tenant: tenantId,
			reason: "forbidden",
		},
		{
			name: "refuses a request for another tenant",
			actor: fullClipActor(),
			tenant: "tenant-b",
			reason: "not_found",
		},
	])("$name", async ({ actor, tenant, reason }) => {
		const fakes = setup();
		const result = await run(fakes, actor, tenant);
		expect(result).toEqual({ ok: false, error: { reason } });
		expect(fakes.state.queue).toEqual([]);
	});

	it("allows an own-scope user who registered the media", async () => {
		const fakes = setup();
		const actor = actorWith(
			[grantFor("media", ["register"], "own")],
			ownerUserId,
		);
		expect((await run(fakes, actor)).ok).toBe(true);
	});

	it("refuses when audio chunks are missing", async () => {
		const fakes = setup({}, false);
		expect(await run(fakes, fullClipActor())).toEqual({
			ok: false,
			error: { reason: "audio_incomplete" },
		});
	});

	it("restarts a failed media and refuses a completed one", async () => {
		const failed = setup({
			processingState: { kind: "failed", reason: "AI service failed." },
		});
		const restarted = await run(failed, fullClipActor());
		expect(restarted.ok && restarted.value.processingState).toEqual({
			kind: "processing",
			queuedAt: expect.any(String),
			stage: "transcript",
		});

		const completed = setup({ processingState: { kind: "completed" } });
		expect(await run(completed, fullClipActor())).toEqual({
			ok: false,
			error: { reason: "not_processable" },
		});
	});
});
