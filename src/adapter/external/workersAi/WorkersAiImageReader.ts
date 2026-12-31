import type { SubtitlePosition } from "../../../domain/entity/styleGuideRule";
import { fail, succeed, type DomainResult } from "../../../domain/result";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";
import type { FileStorage } from "../../../domain/usecase/adapter-interface/external/FileStorage";
import type { ImageReader } from "../../../domain/usecase/adapter-interface/external/ImageReader";
import type { ClipObservation } from "../../../domain/entity/clipCandidateCheck";
import { IMAGE_READER_MODEL } from "./workersAiModels";
import {
	type AiRunner,
	isRecord,
	runWorkersAiModel,
	toBase64,
} from "./workersAiRunner";

const subtitlePositionQuestion =
	"Where is the subtitle text in this frame? Answer with exactly one word: top, middle, bottom, or none.";

export const parseSubtitlePosition = (
	value: unknown,
): DomainResult<SubtitlePosition | null, ExternalServiceError> => {
	if (!isRecord(value) || typeof value.answer !== "string") {
		return fail({ reason: "service_failed" });
	}
	const answer = value.answer.trim().toLowerCase();
	if (answer === "top" || answer === "middle" || answer === "bottom") {
		return succeed(answer);
	}
	if (answer === "none") {
		return succeed(null);
	}
	return fail({ reason: "service_failed" });
};

const imageMimeType = (
	bytes: Uint8Array,
): "image/png" | "image/jpeg" | null => {
	if (bytes[0] === 0x89 && bytes[1] === 0x50) {
		return "image/png";
	}
	if (bytes[0] === 0xff && bytes[1] === 0xd8) {
		return "image/jpeg";
	}
	return null;
};

export class WorkersAiImageReader implements ImageReader {
	constructor(
		private readonly ai: AiRunner,
		private readonly files: FileStorage,
	) {}

	/**
	 * Not connected yet: the reference video observation has no model call.
	 * It reports a service failure rather than inventing values.
	 */
	async readObservation(): Promise<
		DomainResult<ClipObservation, ExternalServiceError>
	> {
		return fail({ reason: "service_failed" as const });
	}

	async readSubtitlePosition(input: {
		fileKey: string;
	}): Promise<DomainResult<SubtitlePosition | null, ExternalServiceError>> {
		const bytes = await this.files.get(input.fileKey);
		const mimeType = bytes === null ? null : imageMimeType(bytes);
		if (bytes === null || mimeType === null) {
			return fail({ reason: "service_failed" });
		}
		const response = await runWorkersAiModel(this.ai, IMAGE_READER_MODEL, {
			task: "query",
			image: `data:${mimeType};base64,${toBase64(bytes)}`,
			question: subtitlePositionQuestion,
			reasoning: false,
			max_tokens: 16,
		});
		return response.ok ? parseSubtitlePosition(response.value) : response;
	}
}
