import type { DomainResult } from "../../../result";
import type { TranscriptSegment } from "../../../entity/sourceMediaTranscript";
import type { ExternalServiceError } from "./ExternalServiceError";

export type TranscriptionInput = {
	sourceMediaId: string;
	fileKey: string;
	/** The length of the audio this call transcribes, which the daily limit charges. */
	durationMs: number;
};

export interface TranscriptionService {
	transcribe(
		input: TranscriptionInput,
	): Promise<DomainResult<readonly TranscriptSegment[], ExternalServiceError>>;
}
