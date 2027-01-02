import { describe, expect, it } from "vitest";
import {
	continueTranscription,
	normalizeChunkSegments,
} from "./continueTranscription";
import { startTranscription } from "./startTranscription";
import { startClipCandidateGeneration } from "./startClipCandidateGeneration";
import {
	completeChunks,
	createClipFakes,
	FakeCandidateGenerator,
	FakeTranscription,
	fullClipActor,
	mediaFixture,
	okSegments,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
import { fail, succeed } from "../../result";

const setup = (
	options: { durationSeconds?: number; processing?: boolean } = {},
) => {
	const fakes = createClipFakes();
	const durationSeconds = options.durationSeconds ?? 600;
	fakes.state.media.set(
		"media-a",
		mediaFixture({
			durationSeconds,
			processingState:
				options.processing === false
					? { kind: "waiting" }
					: { kind: "processing" },
		}),
	);
	for (const chunk of completeChunks("media-a", durationSeconds)) {
		fakes.state.chunks.set(`media-a/${chunk.chunkIndex}`, chunk);
	}
	return fakes;
};

const dependenciesOf = (
	fakes: ReturnType<typeof createClipFakes>,
	transcription: FakeTranscription,
	generator: FakeCandidateGenerator,
) => ({
	sourceMedia: fakes.sourceMedia,
	tenantUserOrganizations: fakes.tenantUserOrganizations,
	audioChunks: fakes.audioChunks,
	transcriptSegments: fakes.transcriptSegments,
	clipCandidates: fakes.clipCandidates,
	generationWindows: fakes.generationWindows,
	transcription,
	candidateGenerator: generator,
	queue: fakes.queue,
});

const runUntil = async (
	fakes: ReturnType<typeof createClipFakes>,
	transcription: FakeTranscription,
	generator: FakeCandidateGenerator,
	limit = 20,
): Promise<string[]> => {
	const outcomes: string[] = [];
	for (let step = 0; step < limit; step += 1) {
		const result = await continueTranscription(
			dependenciesOf(fakes, transcription, generator),
			{
				tenantId,
				sourceMediaId: "media-a",
			},
		);
		if (!result.ok) {
			throw new Error(result.error.reason);
		}
		outcomes.push(result.value);
		if (
			result.value === "completed" ||
			result.value === "failed" ||
			result.value === "skipped"
		) {
			break;
		}
	}
	return outcomes;
};

const oneProposal = () => () =>
	succeed([
		{
			startSeconds: 5,
			endSeconds: 20,
			title: "Intro",
			reason: "Opening remark",
		},
	]);

describe("continueTranscription", () => {
	it("transcribes every chunk with its time offset and completes with candidates", async () => {
		const fakes = setup({ durationSeconds: 120 });
		const transcription = new FakeTranscription(() =>
			okSegments([0, 1000, "hello"]),
		);
		const generator = new FakeCandidateGenerator(oneProposal());

		const outcomes = await runUntil(fakes, transcription, generator);

		expect(outcomes).toEqual([
			"chunk_transcribed",
			"chunk_transcribed",
			"window_generated",
			"completed",
		]);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "completed",
		});
		expect(fakes.state.segments.get("media-a/1")).toEqual([
			{ startMs: 60_000, endMs: 61_000, text: "hello" },
		]);
		expect(
			[...fakes.state.candidates.values()].map((candidate) => candidate.id),
		).toEqual(["media-a-w0-p0"]);
	});

	it("leaves a failed state with a reason when a chunk fails and resumes only that chunk on re-run", async () => {
		const fakes = setup({ durationSeconds: 120 });
		let failNextChunkOne = true;
		const transcription = new FakeTranscription((fileKey) => {
			if (fileKey.endsWith("/1.wav") && failNextChunkOne) {
				failNextChunkOne = false;
				return fail({ reason: "service_failed" });
			}
			return okSegments([0, 1000, "hello"]);
		});
		const generator = new FakeCandidateGenerator(oneProposal());

		const first = await runUntil(fakes, transcription, generator);
		expect(first).toEqual(["chunk_transcribed", "failed"]);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "failed",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		});
		expect(fakes.state.chunks.get("media-a/1")?.status).toEqual({
			kind: "failed",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		});

		const restarted = await startTranscription(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				audioChunks: fakes.audioChunks,
				queue: fakes.queue,
			},
			{ actor: fullClipActor(), tenantId, sourceMediaId: "media-a" },
		);
		expect(restarted.ok).toBe(true);
		const second = await runUntil(fakes, transcription, generator);

		expect(second).toEqual(["chunk_transcribed", "completed"]);
		const requested = await startClipCandidateGeneration(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				clipCandidates: fakes.clipCandidates,
				queue: fakes.queue,
			},
			{ actor: fullClipActor(), tenantId, sourceMediaId: "media-a" },
		);
		expect(requested.ok).toBe(true);
		const windows = await runUntil(fakes, transcription, generator);
		expect(windows).toEqual(["window_generated", "completed"]);
		expect(transcription.calls).toEqual([
			"tenants/tenant-a/source-media/media-a/audio/0.wav",
			"tenants/tenant-a/source-media/media-a/audio/1.wav",
			"tenants/tenant-a/source-media/media-a/audio/1.wav",
		]);
		expect(fakes.state.candidates.size).toBe(1);
	});

	it.each([
		{
			name: "usage limit",
			error: { reason: "limit_reached" as const },
			reason:
				"AI usage limit reached (HTTP 429 or code 3036). Run it again later.",
			reasonCode: "usage_limit",
		},
		{
			name: "service failure",
			error: { reason: "service_failed" as const },
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		},
	])(
		"maps a $name to a failed media reason",
		async ({ error, reason, reasonCode }) => {
			const fakes = setup({ durationSeconds: 60 });
			const transcription = new FakeTranscription(() => fail(error));
			const outcomes = await runUntil(
				fakes,
				transcription,
				new FakeCandidateGenerator(oneProposal()),
			);
			expect(outcomes).toEqual(["failed"]);
			expect(fakes.state.media.get("media-a")?.processingState).toEqual({
				kind: "failed",
				reason,
				reasonCode,
			});
		},
	);

	it("rejects segments with negative start and fails the chunk instead of storing them", async () => {
		const fakes = setup({ durationSeconds: 60 });
		const transcription = new FakeTranscription(() =>
			okSegments([-5, 1000, "bad"]),
		);
		const outcomes = await runUntil(
			fakes,
			transcription,
			new FakeCandidateGenerator(oneProposal()),
		);
		expect(outcomes).toEqual(["failed"]);
		expect(fakes.state.segments.size).toBe(0);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "failed",
			reason: "AI returned an invalid transcription. Run it again.",
			reasonCode: "invalid_transcription",
		});
	});

	it("drops proposals whose times fall outside the media or whose title is empty", async () => {
		const fakes = setup({ durationSeconds: 60 });
		const transcription = new FakeTranscription(() =>
			okSegments([0, 1000, "hello"]),
		);
		const generator = new FakeCandidateGenerator(() =>
			succeed([
				{ startSeconds: 5, endSeconds: 20, title: "Kept", reason: "valid" },
				{
					startSeconds: 5,
					endSeconds: 2000,
					title: "Beyond",
					reason: "too long",
				},
				{
					startSeconds: 30,
					endSeconds: 10,
					title: "Reversed",
					reason: "start after end",
				},
				{ startSeconds: 1, endSeconds: 2, title: "   ", reason: "empty title" },
			]),
		);
		await runUntil(fakes, transcription, generator);
		expect(
			[...fakes.state.candidates.values()].map((candidate) => candidate.title),
		).toEqual(["Kept"]);
	});

	it("fails the media with a reason when every AI proposal is invalid, and can be run again", async () => {
		const fakes = setup({ durationSeconds: 60 });
		const transcription = new FakeTranscription(() =>
			okSegments([0, 1000, "hello"]),
		);
		const generator = new FakeCandidateGenerator(() =>
			succeed([
				{
					startSeconds: 30,
					endSeconds: 10,
					title: "Reversed",
					reason: "start after end",
				},
				{ startSeconds: 1, endSeconds: 2, title: "   ", reason: "empty title" },
			]),
		);

		const outcomes = await runUntil(fakes, transcription, generator);

		expect(outcomes).toEqual(["chunk_transcribed", "failed"]);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "failed",
			reason: "AI returned no valid clip candidates. Run it again.",
			reasonCode: "job_failed",
		});
		expect(fakes.state.candidates.size).toBe(0);

		const restarted = await startTranscription(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				audioChunks: fakes.audioChunks,
				queue: fakes.queue,
			},
			{ actor: fullClipActor(), tenantId, sourceMediaId: "media-a" },
		);
		expect(restarted.ok).toBe(true);
		expect(fakes.state.media.get("media-a")?.processingState.kind).toBe(
			"processing",
		);
	});

	it("does not duplicate candidates when a window is generated again", async () => {
		const fakes = setup({ durationSeconds: 60 });
		const transcription = new FakeTranscription(() =>
			okSegments([0, 1000, "hello"]),
		);
		const generator = new FakeCandidateGenerator(oneProposal());
		await runUntil(fakes, transcription, generator);
		fakes.state.windows.clear();
		fakes.state.media.set(
			"media-a",
			mediaFixture({
				durationSeconds: 60,
				processingState: { kind: "processing" },
			}),
		);
		await runUntil(fakes, transcription, generator);
		expect(fakes.state.candidates.size).toBe(1);
	});

	it("fails the media when a stored chunk is missing", async () => {
		const fakes = setup({ durationSeconds: 120 });
		fakes.state.chunks.delete("media-a/1");
		const outcomes = await runUntil(
			fakes,
			new FakeTranscription(() => okSegments()),
			new FakeCandidateGenerator(oneProposal()),
		);
		expect(outcomes).toEqual(["failed"]);
		expect(fakes.state.media.get("media-a")?.processingState).toEqual({
			kind: "failed",
			reason: "Audio chunks are incomplete.",
			reasonCode: "audio_incomplete",
		});
	});

	it("skips a media that is not processing", async () => {
		const fakes = setup({ processing: false });
		const outcomes = await runUntil(
			fakes,
			new FakeTranscription(() => okSegments()),
			new FakeCandidateGenerator(oneProposal()),
		);
		expect(outcomes).toEqual(["skipped"]);
	});
});

describe("normalizeChunkSegments", () => {
	it.each([
		{
			name: "clamps an end past the chunk and drops blank text",
			input: [
				{ startMs: 0, endMs: 9000, text: " a " },
				{ startMs: 1000, endMs: 2000, text: "  " },
			],
			output: [{ startMs: 0, endMs: 5000, text: "a" }],
			ok: true,
		},
		{
			name: "drops a segment that starts after the chunk",
			input: [{ startMs: 6000, endMs: 7000, text: "late" }],
			output: [],
			ok: true,
		},
		{
			name: "rejects an end before the start",
			input: [{ startMs: 2000, endMs: 1000, text: "x" }],
			output: undefined,
			ok: false,
		},
	])("$name", ({ input, output, ok }) => {
		const result = normalizeChunkSegments(input, 5000);
		expect(result.ok).toBe(ok);
		if (result.ok) {
			expect(result.value).toEqual(output);
		}
	});
});
