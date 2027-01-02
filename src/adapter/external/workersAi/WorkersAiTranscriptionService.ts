import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import { fail, succeed, type DomainResult } from "../../../domain/result";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";
import type { FileStorage } from "../../../domain/usecase/adapter-interface/external/FileStorage";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import { TRANSCRIPTION_MODEL } from "./workersAiModels";
import {
	type AiRunner,
	isRecord,
	runWorkersAiModel,
	toBase64,
} from "./workersAiRunner";

export const parseWhisperOutput = (
	value: unknown,
): DomainResult<readonly TranscriptSegment[], ExternalServiceError> => {
	if (!isRecord(value) || !Array.isArray(value.segments)) {
		return fail({ reason: "service_failed" });
	}
	const segments: TranscriptSegment[] = [];
	for (const item of value.segments) {
		if (
			!isRecord(item) ||
			typeof item.start !== "number" ||
			typeof item.end !== "number" ||
			typeof item.text !== "string"
		) {
			return fail({ reason: "service_failed" });
		}
		segments.push({
			startMs: Math.round(item.start * 1000),
			endMs: Math.round(item.end * 1000),
			text: item.text,
		});
	}
	return succeed(segments);
};

export class WorkersAiTranscriptionService implements TranscriptionService {
	constructor(
		private readonly ai: AiRunner,
		private readonly files: FileStorage,
	) {}

	async transcribe(input: {
		sourceMediaId: string;
		fileKey: string;
	}): Promise<
		DomainResult<readonly TranscriptSegment[], ExternalServiceError>
	> {
		const bytes = await this.files.get(input.fileKey);
		if (bytes === null) {
			return fail({ reason: "service_failed" });
		}
		const response = await runWorkersAiModel(this.ai, TRANSCRIPTION_MODEL, {
			audio: toBase64(bytes),
			task: "transcribe",
		});
		return response.ok ? parseWhisperOutput(response.value) : response;
	}
}
