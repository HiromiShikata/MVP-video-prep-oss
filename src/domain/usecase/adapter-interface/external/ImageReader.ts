import type { DomainResult } from "../../../result";
import type { SubtitlePosition } from "../../../entity/styleGuideRule";
import type { ClipObservation } from "../../../entity/clipCandidateCheck";
import type { ExternalServiceError } from "./ExternalServiceError";

export interface ImageReader {
	readSubtitlePosition(input: {
		fileKey: string;
	}): Promise<DomainResult<SubtitlePosition | null, ExternalServiceError>>;
	readObservation(input: {
		fileKey: string;
		atSeconds: number;
	}): Promise<DomainResult<ClipObservation, ExternalServiceError>>;
}
