import type { DomainResult } from "../../../result";
import type { SubtitlePosition } from "../../../entity/styleGuideRule";
import type { ExternalServiceError } from "./ExternalServiceError";

export interface ImageReader {
	readSubtitlePosition(input: {
		fileKey: string;
	}): Promise<DomainResult<SubtitlePosition | null, ExternalServiceError>>;
}
