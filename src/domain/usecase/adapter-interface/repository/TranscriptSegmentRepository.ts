import type { TranscriptSegment } from "../../../entity/sourceMediaTranscript";

export interface TranscriptSegmentRepository {
	replaceChunk(
		tenantId: string,
		sourceMediaId: string,
		chunkIndex: number,
		segments: readonly TranscriptSegment[],
	): Promise<void>;
	findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly TranscriptSegment[]>;
}
