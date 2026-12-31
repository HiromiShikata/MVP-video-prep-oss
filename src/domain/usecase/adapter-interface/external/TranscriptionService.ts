import type { DomainResult } from "../../../result";
import type { TranscriptSegment } from "../../../entity/sourceMediaTranscript";
import type { ExternalServiceError } from "./ExternalServiceError";

export interface TranscriptionService {
	transcribe(input: {
		sourceMediaId: string;
		fileKey: string;
	}): Promise<DomainResult<readonly TranscriptSegment[], ExternalServiceError>>;
}
