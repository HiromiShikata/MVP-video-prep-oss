import type { SubtitlePosition } from "../../../domain/entity/styleGuideRule";
import type { ClipObservation } from "../../../domain/entity/clipCandidateCheck";
import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import { fail, succeed, type DomainResult } from "../../../domain/result";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";
import type { FileStorage } from "../../../domain/usecase/adapter-interface/external/FileStorage";
import type { ImageReader } from "../../../domain/usecase/adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import { expectedAudioChunkCount } from "../../../domain/usecase/clip/clipConstants";
import { referenceVideoDerivedPrefix } from "../../../domain/usecase/clip/uploadReferenceVideoAudio";
import type { SubtitlePositionReader } from "../../../domain/usecase/adapter-interface/external/SubtitlePositionReader";

type VideoRow = { id: string; tenant_id: string; duration_seconds: number };

const referenceVideoById = (db: D1Database, id: string) =>
	db
		.prepare(
			"SELECT v.id, g.tenant_id, v.duration_seconds FROM style_guide_reference_videos v JOIN style_guides g ON g.id = v.style_guide_id WHERE v.id=?",
		)
		.bind(id)
		.first<VideoRow>();

const referenceVideoByFileKey = (db: D1Database, fileKey: string) =>
	db
		.prepare(
			"SELECT v.id, g.tenant_id, v.duration_seconds FROM style_guide_reference_videos v JOIN style_guides g ON g.id = v.style_guide_id WHERE v.file_key=?",
		)
		.bind(fileKey)
		.first<VideoRow>();

export class ReferenceVideoTranscriptionService
	implements TranscriptionService
{
	constructor(
		private readonly db: D1Database,
		private readonly perChunk: TranscriptionService,
	) {}

	async transcribe(input: {
		sourceMediaId: string;
		fileKey: string;
	}): Promise<
		DomainResult<readonly TranscriptSegment[], ExternalServiceError>
	> {
		const video = await referenceVideoById(this.db, input.sourceMediaId);
		if (!video) {
			return fail({ reason: "service_failed" });
		}
		const chunks = await this.db
			.prepare(
				"SELECT file_key, start_ms, duration_ms FROM source_media_audio_chunks WHERE tenant_id=? AND source_media_id=? ORDER BY chunk_index",
			)
			.bind(video.tenant_id, video.id)
			.all<{ file_key: string; start_ms: number; duration_ms: number }>();
		if (
			chunks.results.length !== expectedAudioChunkCount(video.duration_seconds)
		) {
			return fail({ reason: "service_failed" });
		}
		const segments: TranscriptSegment[] = [];
		for (const chunk of chunks.results) {
			const transcribed = await this.perChunk.transcribe({
				sourceMediaId: video.id,
				fileKey: chunk.file_key,
				durationMs: chunk.duration_ms,
			});
			if (!transcribed.ok) {
				return fail(transcribed.error);
			}
			for (const segment of transcribed.value) {
				segments.push({
					startMs: segment.startMs + chunk.start_ms,
					endMs: segment.endMs + chunk.start_ms,
					text: segment.text,
				});
			}
		}
		return succeed(segments);
	}
}

export class ReferenceVideoImageReader implements ImageReader {
	constructor(
		private readonly db: D1Database,
		private readonly files: FileStorage,
		private readonly subtitles: SubtitlePositionReader,
	) {}

	readSubtitlePosition(input: {
		fileKey: string;
	}): Promise<DomainResult<SubtitlePosition | null, ExternalServiceError>> {
		return this.subtitles.readSubtitlePosition(input);
	}

	async readObservation(input: {
		fileKey: string;
		atSeconds: number;
	}): Promise<DomainResult<ClipObservation, ExternalServiceError>> {
		const video = await referenceVideoByFileKey(this.db, input.fileKey);
		if (!video) {
			return fail({ reason: "service_failed" });
		}
		const base = `${referenceVideoDerivedPrefix({ fileKey: input.fileKey })}frames/${Math.round(input.atSeconds * 1000)}`;
		const frameKey = (await this.files.get(`${base}.png`))
			? `${base}.png`
			: (await this.files.get(`${base}.jpg`))
				? `${base}.jpg`
				: null;
		if (frameKey === null) {
			return fail({ reason: "service_failed" });
		}
		const position = await this.subtitles.readSubtitlePosition({
			fileKey: frameKey,
		});
		if (!position.ok) {
			return fail(position.error);
		}
		return succeed({
			durationSeconds: video.duration_seconds,
			subtitlePosition: position.value,
			maxSubtitleCharsPerLine: null,
		});
	}
}
