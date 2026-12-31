import type { DomainResult } from "../../../result";
import type { TranscriptSegment } from "../../../entity/sourceMediaTranscript";
import type { ExternalServiceError } from "./ExternalServiceError";

export type ClipCandidateProposal = {
	startSeconds: number;
	endSeconds: number;
	title: string;
	reason: string;
};

export interface ClipCandidateGenerator {
	generate(input: {
		transcript: readonly TranscriptSegment[];
		sourceDurationSeconds: number;
	}): Promise<
		DomainResult<readonly ClipCandidateProposal[], ExternalServiceError>
	>;
}
