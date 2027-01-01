import { describe, expect, it } from "vitest";
import {
	uploadSourceMediaAudioChunk,
	uploadSourceMediaFrame,
} from "./uploadSourceMediaAudio";
import {
	actorWith,
	createClipFakes,
	fullClipActor,
	grantFor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";

const wavBytes = (length = 64): Uint8Array => {
	const bytes = new Uint8Array(length);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

const setup = () => {
	const fakes = createClipFakes();
	fakes.state.media.set("media-a", mediaFixture({ durationSeconds: 900 }));
	return fakes;
};

const chunkDeps = (fakes: ReturnType<typeof createClipFakes>) => ({
	sourceMedia: fakes.sourceMedia,
	tenantUserOrganizations: fakes.tenantUserOrganizations,
	files: fakes.files,
	audioChunks: fakes.audioChunks,
});

describe("uploadSourceMediaAudioChunk", () => {
	it.each([
		{
			name: "stores a valid first chunk",
			chunkIndex: 0,
			startMs: 0,
			durationMs: 60_000,
			bytes: wavBytes(),
			reason: undefined,
		},
		{
			name: "stores the last chunk of the media",
			chunkIndex: 14,
			startMs: 840_000,
			durationMs: 60_000,
			bytes: wavBytes(),
			reason: undefined,
		},
		{
			name: "refuses an index past the media",
			chunkIndex: 15,
			startMs: 900_000,
			durationMs: 1000,
			bytes: wavBytes(),
			reason: "chunk_index",
		},
		{
			name: "refuses a start that does not match the index",
			chunkIndex: 1,
			startMs: 100_000,
			durationMs: 60_000,
			bytes: wavBytes(),
			reason: "start_ms",
		},
		{
			name: "refuses a chunk longer than five minutes",
			chunkIndex: 0,
			startMs: 0,
			durationMs: 60_001,
			bytes: wavBytes(),
			reason: "duration_ms",
		},
		{
			name: "refuses an empty body",
			chunkIndex: 0,
			startMs: 0,
			durationMs: 1000,
			bytes: new Uint8Array(0),
			reason: "audio_size",
		},
		{
			name: "refuses bytes that are not WAV",
			chunkIndex: 0,
			startMs: 0,
			durationMs: 1000,
			bytes: new TextEncoder().encode("not audio at all"),
			reason: "audio_format",
		},
	])("$name", async ({ chunkIndex, startMs, durationMs, bytes, reason }) => {
		const fakes = setup();
		const result = await uploadSourceMediaAudioChunk(chunkDeps(fakes), {
			actor: fullClipActor(),
			tenantId,
			sourceMediaId: "media-a",
			chunkIndex,
			startMs,
			durationMs,
			bytes,
		});
		if (reason === undefined) {
			expect(result).toEqual({ ok: true, value: { chunkIndex } });
			expect(
				fakes.state.files.get(
					`tenants/tenant-a/source-media/media-a/audio/${chunkIndex}.wav`,
				),
			).toEqual(bytes);
			expect(fakes.state.chunks.get(`media-a/${chunkIndex}`)?.status).toEqual({
				kind: "waiting",
			});
		} else {
			expect(result).toEqual({
				ok: false,
				error: { reason: "invalid_input", detail: reason },
			});
			expect(fakes.state.files.size).toBe(0);
		}
	});

	it("refuses an actor without the register permission", async () => {
		const fakes = setup();
		const result = await uploadSourceMediaAudioChunk(chunkDeps(fakes), {
			actor: actorWith([grantFor("media", ["view"])]),
			tenantId,
			sourceMediaId: "media-a",
			chunkIndex: 0,
			startMs: 0,
			durationMs: 1000,
			bytes: wavBytes(),
		});
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});

describe("uploadSourceMediaFrame", () => {
	it.each([
		{
			name: "stores a png frame",
			atSeconds: 12,
			bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]),
			key: "frames/12000.png",
			reason: undefined,
		},
		{
			name: "stores a jpeg frame",
			atSeconds: 1.5,
			bytes: new Uint8Array([0xff, 0xd8, 0xff, 1]),
			key: "frames/1500.jpg",
			reason: undefined,
		},
		{
			name: "refuses a time past the media",
			atSeconds: 901,
			bytes: new Uint8Array([0xff, 0xd8, 0xff]),
			key: "",
			reason: "at_seconds",
		},
		{
			name: "refuses an unknown image format",
			atSeconds: 2,
			bytes: new Uint8Array([1, 2, 3]),
			key: "",
			reason: "frame_format",
		},
	])("$name", async ({ atSeconds, bytes, key, reason }) => {
		const fakes = setup();
		const result = await uploadSourceMediaFrame(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				frames: fakes.frames,
			},
			{
				actor: fullClipActor(),
				tenantId,
				sourceMediaId: "media-a",
				atSeconds,
				bytes,
			},
		);
		if (reason === undefined) {
			expect(result.ok).toBe(true);
			expect(
				fakes.state.files.has(`tenants/tenant-a/source-media/media-a/${key}`),
			).toBe(true);
		} else {
			expect(result).toEqual({
				ok: false,
				error: { reason: "invalid_input", detail: reason },
			});
		}
	});
});
