import { describe, expect, it } from "vitest";
import { planAudioChunks } from "./audioChunks";

describe("planAudioChunks", () => {
	it.each<{
		name: string;
		durationSeconds: number;
		chunkSeconds?: number;
		expected: ReturnType<typeof planAudioChunks>;
	}>([
		{ name: "no length gives no chunks", durationSeconds: 0, expected: [] },
		{
			name: "a negative length gives no chunks",
			durationSeconds: -1,
			expected: [],
		},
		{
			name: "a short video is one chunk",
			durationSeconds: 12.5,
			expected: [{ index: 0, startMs: 0, durationMs: 12500 }],
		},
		{
			name: "a video of exactly one chunk is one chunk",
			durationSeconds: 60,
			expected: [{ index: 0, startMs: 0, durationMs: 60000 }],
		},
		{
			name: "a longer video is split into 60 second chunks with a shorter last chunk",
			durationSeconds: 130,
			expected: [
				{ index: 0, startMs: 0, durationMs: 60000 },
				{ index: 1, startMs: 60000, durationMs: 60000 },
				{ index: 2, startMs: 120000, durationMs: 10000 },
			],
		},
		{
			name: "the chunk length can be given",
			durationSeconds: 5,
			chunkSeconds: 2,
			expected: [
				{ index: 0, startMs: 0, durationMs: 2000 },
				{ index: 1, startMs: 2000, durationMs: 2000 },
				{ index: 2, startMs: 4000, durationMs: 1000 },
			],
		},
	])("$name", ({ durationSeconds, chunkSeconds, expected }) => {
		expect(planAudioChunks(durationSeconds, chunkSeconds)).toEqual(expected);
	});
});
