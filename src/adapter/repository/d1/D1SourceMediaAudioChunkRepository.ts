import { decodeProcessingState } from "../../../domain/entity/processingState";
import type {
	SourceMediaAudioChunk,
	SourceMediaAudioChunkRepository,
} from "../../../domain/usecase/adapter-interface/repository/SourceMediaAudioChunkRepository";

export class D1SourceMediaAudioChunkRepository
	implements SourceMediaAudioChunkRepository
{
	constructor(private readonly db: D1Database) {}

	async save(chunk: SourceMediaAudioChunk): Promise<void> {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO source_media_audio_chunks VALUES (?,?,?,?,?,?,?)",
			)
			.bind(
				chunk.tenantId,
				chunk.sourceMediaId,
				chunk.chunkIndex,
				chunk.fileKey,
				chunk.startMs,
				chunk.durationMs,
				JSON.stringify(chunk.status),
			)
			.run();
	}

	async findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly SourceMediaAudioChunk[]> {
		const result = await this.db
			.prepare(
				"SELECT * FROM source_media_audio_chunks WHERE tenant_id=? AND source_media_id=? ORDER BY chunk_index",
			)
			.bind(tenantId, sourceMediaId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			tenantId: String(row.tenant_id),
			sourceMediaId: String(row.source_media_id),
			chunkIndex: Number(row.chunk_index),
			fileKey: String(row.file_key),
			startMs: Number(row.start_ms),
			durationMs: Number(row.duration_ms),
			status: decodeProcessingState(JSON.parse(String(row.status_json))),
		}));
	}
}
