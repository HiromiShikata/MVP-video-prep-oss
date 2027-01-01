import {
	transcriptionSecondsOf,
	transcriptionUsageDay,
} from "../../../domain/entity/transcriptionDailyLimit";
import { fail, type DomainResult } from "../../../domain/result";
import type { Clock } from "../../../domain/usecase/adapter-interface/external/Clock";
import type {
	TranscriptionInput,
	TranscriptionService,
} from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import type { ExternalServiceError } from "../../../domain/usecase/adapter-interface/external/ExternalServiceError";
import type { TranscriptSegment } from "../../../domain/entity/sourceMediaTranscript";
import type { TranscriptionUsageRepository } from "../../../domain/usecase/adapter-interface/repository/TranscriptionUsageRepository";

/** Refuses a transcription before the model is called once the day's audio total would pass the limit. */
export class DailyLimitedTranscriptionService implements TranscriptionService {
	constructor(
		private readonly d: {
			inner: TranscriptionService;
			usage: TranscriptionUsageRepository;
			clock: Clock;
			limitSeconds: number;
		},
	) {}

	async transcribe(
		input: TranscriptionInput,
	): Promise<DomainResult<readonly TranscriptSegment[], ExternalServiceError>> {
		const reserved = await this.d.usage.reserveSeconds(
			transcriptionUsageDay(this.d.clock.now()),
			transcriptionSecondsOf(input.durationMs),
			this.d.limitSeconds,
		);
		if (!reserved) return fail({ reason: "daily_limit_reached" });
		return this.d.inner.transcribe(input);
	}
}
