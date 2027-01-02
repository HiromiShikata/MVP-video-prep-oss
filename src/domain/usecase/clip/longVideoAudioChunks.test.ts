import {
	mkdtempSync,
	openSync,
	readSync,
	rmSync,
	statSync,
	writeSync,
	closeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AUDIO_CHUNK_MAX_BYTES, AUDIO_CHUNK_SECONDS } from "./clipConstants";
import { isAudioChunkSetComplete } from "./audioChunkSet";
import {
	createClipFakes,
	fullClipActor,
	mediaFixture,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";
import { uploadSourceMediaAudioChunk } from "./uploadSourceMediaAudio";

const sampleRate = 16_000;
const bytesPerSecond = sampleRate * 2;
const durationSeconds = 60 * 60;
const headerBytes = 44;

const wavHeader = (dataBytes: number): Uint8Array => {
	const header = new Uint8Array(headerBytes);
	const view = new DataView(header.buffer);
	const text = (offset: number, value: string) => {
		for (let index = 0; index < value.length; index += 1) {
			view.setUint8(offset + index, value.charCodeAt(index));
		}
	};
	text(0, "RIFF");
	view.setUint32(4, 36 + dataBytes, true);
	text(8, "WAVE");
	text(12, "fmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, bytesPerSecond, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, "data");
	view.setUint32(40, dataBytes, true);
	return header;
};

let workDir = "";
let generatedPath = "";

beforeAll(() => {
	workDir = mkdtempSync(join(tmpdir(), "stylecut-audio-"));
	generatedPath = join(workDir, "sixty-minutes.wav");
	const fd = openSync(generatedPath, "w");
	writeSync(fd, wavHeader(durationSeconds * bytesPerSecond));
	const silence = new Uint8Array(1024 * 1024);
	const blocks = Math.ceil((durationSeconds * bytesPerSecond) / silence.length);
	for (let block = 0; block < blocks; block += 1) {
		writeSync(fd, silence);
	}
	closeSync(fd);
});

afterAll(() => {
	rmSync(workDir, { recursive: true, force: true });
});

describe("sixty minute video audio chunks", () => {
	it("splits the generated WAV into sixty second chunks that each fit the upload limit and complete the set", async () => {
		expect(statSync(generatedPath).size).toBeGreaterThan(
			durationSeconds * bytesPerSecond,
		);
		const fakes = createClipFakes();
		fakes.state.media.set(
			"media-long",
			mediaFixture({ id: "media-long", durationSeconds }),
		);
		const chunkCount = durationSeconds / AUDIO_CHUNK_SECONDS;
		const chunkBytes = AUDIO_CHUNK_SECONDS * bytesPerSecond;
		const fd = openSync(generatedPath, "r");
		try {
			for (let index = 0; index < chunkCount; index += 1) {
				const pcm = new Uint8Array(chunkBytes);
				const read = readSync(
					fd,
					pcm,
					0,
					chunkBytes,
					headerBytes + index * chunkBytes,
				);
				expect(read).toBe(chunkBytes);
				const bytes = new Uint8Array(headerBytes + chunkBytes);
				bytes.set(wavHeader(chunkBytes), 0);
				bytes.set(pcm, headerBytes);
				expect(bytes.length).toBeLessThanOrEqual(AUDIO_CHUNK_MAX_BYTES);
				const result = await uploadSourceMediaAudioChunk(
					{
						sourceMedia: fakes.sourceMedia,
						tenantUserOrganizations: fakes.tenantUserOrganizations,
						files: fakes.files,
						audioChunks: fakes.audioChunks,
					},
					{
						actor: fullClipActor(),
						tenantId,
						sourceMediaId: "media-long",
						chunkIndex: index,
						startMs: index * AUDIO_CHUNK_SECONDS * 1000,
						durationMs: AUDIO_CHUNK_SECONDS * 1000,
						bytes,
					},
				);
				expect(result.ok).toBe(true);
				fakes.state.files.clear();
			}
		} finally {
			closeSync(fd);
		}
		const stored = await fakes.audioChunks.findAll(tenantId, "media-long");
		expect(stored).toHaveLength(60);
		expect(isAudioChunkSetComplete(stored, durationSeconds)).toBe(true);
	});

	it("refuses a thirteenth chunk for a sixty minute media", async () => {
		const fakes = createClipFakes();
		fakes.state.media.set(
			"media-long",
			mediaFixture({ id: "media-long", durationSeconds }),
		);
		const result = await uploadSourceMediaAudioChunk(
			{
				sourceMedia: fakes.sourceMedia,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: fullClipActor(),
				tenantId,
				sourceMediaId: "media-long",
				chunkIndex: 60,
				startMs: 60 * AUDIO_CHUNK_SECONDS * 1000,
				durationMs: 1000,
				bytes: wavHeader(0),
			},
		);
		expect(result).toEqual({
			ok: false,
			error: { reason: "invalid_input", detail: "chunk_index" },
		});
	});
});
