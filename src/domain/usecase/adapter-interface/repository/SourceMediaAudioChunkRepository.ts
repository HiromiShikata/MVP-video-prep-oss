import type { ProcessingState } from "../../../entity/processingState";

export type SourceMediaAudioChunk = {
	tenantId: string;
	sourceMediaId: string;
	chunkIndex: number;
	fileKey: string;
	startMs: number;
	durationMs: number;
	status: ProcessingState;
};

export interface SourceMediaAudioChunkRepository {
	save(chunk: SourceMediaAudioChunk): Promise<void>;
	findAll(
		tenantId: string,
		sourceMediaId: string,
	): Promise<readonly SourceMediaAudioChunk[]>;
}
