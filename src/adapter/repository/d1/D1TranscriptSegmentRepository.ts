import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import type { TranscriptSegmentRepository } from "../../../domain/usecase/adapter-interface/repository/TranscriptSegmentRepository";

export class D1TranscriptSegmentRepository
	implements TranscriptSegmentRepository
{
	constructor(private readonly db: D1Database) {}

	async replaceChunk(
		tenantId: string,
		sourceMediaId: string,
		chunkIndex: number,
		segments: readonly TranscriptSegment[],
	): Promise<void> {
		const statements = [
			this.db
				.prepare(
					"DELETE FROM transcript_segments WHERE tenant_id=? AND source_media_id=? AND chunk_index=?",
				)
				.bind(tenantId, sourceMediaId, chunkIndex),
			...segments.map((segment, segmentIndex) =>
				this.db
					.prepare("INSERT INTO transcript_segments VALUES (?,?,?,?,?,?,?)")
					.bind(
						tenantId,
						sourceMediaId,
						chunkIndex,
						segmentIndex,
						segment.startMs,
						segment.endMs,
						segment.text,
					),
			),
		];
		await this.db.batch(statements);
	}

	async findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly TranscriptSegment[]> {
		const result = await this.db
			.prepare(
				"SELECT start_ms, end_ms, text FROM transcript_segments WHERE tenant_id=? AND source_media_id=? ORDER BY chunk_index, segment_index",
			)
			.bind(tenantId, sourceMediaId)
			.all<Record<string, unknown>>();
		return result.results.map((row) => ({
			startMs: Number(row.start_ms),
			endMs: Number(row.end_ms),
			text: String(row.text),
		}));
	}
}
