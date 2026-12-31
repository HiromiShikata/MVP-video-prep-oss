import type { DomainResult } from "../../../result";
import type { SubtitlePosition } from "../../../entity/styleGuideRule";
import type { ExternalServiceError } from "./ExternalServiceError";

/** What one frame of a reference video shows, as the style guide reads it. */
export type VideoObservation = {
	durationSeconds: number;
	subtitlePosition: SubtitlePosition | null;
	maxSubtitleCharsPerLine: number | null;
};

export interface ImageReader {
	readSubtitlePosition(input: {
		fileKey: string;
	}): Promise<DomainResult<SubtitlePosition | null, ExternalServiceError>>;
	readObservation(input: {
		fileKey: string;
		atSeconds: number;
	}): Promise<DomainResult<VideoObservation, ExternalServiceError>>;
}
