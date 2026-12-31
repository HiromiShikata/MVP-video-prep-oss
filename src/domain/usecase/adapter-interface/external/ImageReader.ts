import type { DomainResult } from "../../../result";
import type { ClipObservation } from "../../../entity/clipCandidateCheck";
import type { ExternalServiceError } from "./ExternalServiceError";

export interface ImageReader {
	readObservation(input: {
		fileKey: string;
		atSeconds: number;
	}): Promise<DomainResult<ClipObservation, ExternalServiceError>>;
}
