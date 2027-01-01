import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import { succeed } from "../../../domain/result";
import type { FileStorage } from "../../../domain/usecase/adapter-interface/external/FileStorage";
import type { SubtitlePositionReader } from "../../../domain/usecase/adapter-interface/external/SubtitlePositionReader";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import { openLocalEnv } from "../../repository/d1/testDatabase";
import {
	ReferenceVideoImageReader,
	ReferenceVideoTranscriptionService,
} from "./referenceVideoPorts";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

const videoKey = "videos/video-a.mp4";
const shortVideoKey = "videos/video-b.mp4";

const seed = async (): Promise<void> => {
	const db = local.env.DB;
	const statements = [
		db
			.prepare(
				"INSERT INTO style_guides (id, tenant_id, name, updated_at, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?)",
			)
			.bind(
				"guide-a",
				"tenant-a",
				"Guide",
				"2026-01-01T00:00:00.000Z",
				"user-a",
			),
		db
			.prepare(
				"INSERT INTO style_guide_reference_videos (id, style_guide_id, file_key, duration_seconds, kind, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind("video-a", "guide-a", videoKey, 120, "finished", "user-a"),
		db
			.prepare(
				"INSERT INTO style_guide_reference_videos (id, style_guide_id, file_key, duration_seconds, kind, created_by_tenant_user_id) VALUES (?, ?, ?, ?, ?, ?)",
			)
			.bind("video-b", "guide-a", shortVideoKey, 120, "finished", "user-a"),
		...[0, 1].map((index) =>
			db
				.prepare(
					"INSERT INTO source_media_audio_chunks (tenant_id, source_media_id, chunk_index, file_key, start_ms, duration_ms, status_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
				)
				.bind(
					"tenant-a",
					"video-a",
					index,
					`${videoKey}.derived/audio/${index}.wav`,
					index * 60_000,
					60_000,
					'{"kind":"waiting"}',
				),
		),
		db
			.prepare(
				"INSERT INTO source_media_audio_chunks (tenant_id, source_media_id, chunk_index, file_key, start_ms, duration_ms, status_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(
				"tenant-a",
				"video-b",
				0,
				`${shortVideoKey}.derived/audio/0.wav`,
				0,
				60_000,
				'{"kind":"waiting"}',
			),
	];
	await db.batch(statements);
};

const storedFiles = (keys: readonly string[]): FileStorage =>
	({
		put: async () => undefined,
		get: async (key: string) =>
			keys.includes(key) ? new Uint8Array([1]) : null,
	}) as unknown as FileStorage;

class PerChunk implements TranscriptionService {
	readonly calls: string[] = [];
	async transcribe(input: { sourceMediaId: string; fileKey: string }) {
		this.calls.push(input.fileKey);
		return succeed<TranscriptSegment[]>([
			{ startMs: 500, endMs: 1500, text: "hello" },
		]);
	}
}

const subtitles: SubtitlePositionReader = {
	readSubtitlePosition: async () => succeed("bottom" as const),
};

beforeEach(async () => {
	await local.env.DB.prepare("DELETE FROM source_media_audio_chunks").run();
	await local.env.DB.prepare("DELETE FROM style_guide_reference_videos").run();
	await local.env.DB.prepare("DELETE FROM style_guides").run();
	await seed();
});

describe("ReferenceVideoTranscriptionService", () => {
	it("transcribes each stored chunk in order and shifts its segments by the chunk start", async () => {
		const perChunk = new PerChunk();
		const service = new ReferenceVideoTranscriptionService(
			local.env.DB,
			perChunk,
		);
		const result = await service.transcribe({
			sourceMediaId: "video-a",
			fileKey: videoKey,
		});
		expect(perChunk.calls).toEqual([
			`${videoKey}.derived/audio/0.wav`,
			`${videoKey}.derived/audio/1.wav`,
		]);
		expect(result).toEqual({
			ok: true,
			value: [
				{ startMs: 500, endMs: 1500, text: "hello" },
				{ startMs: 60_500, endMs: 61_500, text: "hello" },
			],
		});
	});

	it("refuses to transcribe while the stored chunks do not cover the video", async () => {
		const service = new ReferenceVideoTranscriptionService(
			local.env.DB,
			new PerChunk(),
		);
		const result = await service.transcribe({
			sourceMediaId: "video-b",
			fileKey: shortVideoKey,
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "service_failed" },
		});
	});
});

describe("ReferenceVideoImageReader", () => {
	it("reads the subtitle position from the stored frame at the requested second", async () => {
		const reader = new ReferenceVideoImageReader(
			local.env.DB,
			storedFiles([`${videoKey}.derived/frames/3000.png`]),
			subtitles,
		);
		const result = await reader.readObservation({
			fileKey: videoKey,
			atSeconds: 3,
		});
		expect(result).toEqual({
			ok: true,
			value: {
				durationSeconds: 120,
				subtitlePosition: "bottom",
				maxSubtitleCharsPerLine: null,
			},
		});
	});

	it("refuses when no stored frame exists at the requested second", async () => {
		const reader = new ReferenceVideoImageReader(
			local.env.DB,
			storedFiles([]),
			subtitles,
		);
		const result = await reader.readObservation({
			fileKey: videoKey,
			atSeconds: 4,
		});
		expect(result).toEqual({
			ok: false,
			error: { reason: "service_failed" },
		});
	});
});
