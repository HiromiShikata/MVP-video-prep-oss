import { D1ClipCandidateCheckRepository } from "../adapter/repository/d1/D1ClipCandidateCheckRepository";
import { D1ClipCandidateRepository } from "../adapter/repository/d1/D1ClipCandidateRepository";
import { D1ClipExportJobRepository } from "../adapter/repository/d1/D1ClipExportJobRepository";
import { D1ClipGenerationWindowRepository } from "../adapter/repository/d1/D1ClipGenerationWindowRepository";
import { D1ClipSubtitleDraftRepository } from "../adapter/repository/d1/D1ClipSubtitleDraftRepository";
import { D1SourceMediaAudioChunkRepository } from "../adapter/repository/d1/D1SourceMediaAudioChunkRepository";
import { D1SourceMediaDataRepository } from "../adapter/repository/d1/D1SourceMediaDataRepository";
import { D1SourceMediaFrameRepository } from "../adapter/repository/d1/D1SourceMediaFrameRepository";
import { D1SourceMediaRepository } from "../adapter/repository/d1/D1SourceMediaRepository";
import { D1StyleGuideRepository } from "../adapter/repository/d1/D1StyleGuideRepository";
import { D1TenantUserOrganizationRepository } from "../adapter/repository/d1/D1TenantUserOrganizationRepository";
import { D1StyleGuideReader } from "../adapter/repository/d1/D1StyleGuideReader";
import { D1StaleProcessingRepository } from "../adapter/repository/d1/D1StaleProcessingRepository";
import { D1TranscriptSegmentRepository } from "../adapter/repository/d1/D1TranscriptSegmentRepository";
import { R2FileStorage } from "../adapter/external/r2/R2FileStorage";
import { CloudflareClipJobQueue } from "../adapter/external/queue/CloudflareClipJobQueue";
import { WorkersAiClipCandidateGenerator } from "../adapter/external/workersAi/WorkersAiClipCandidateGenerator";
import { WorkersAiImageReader } from "../adapter/external/workersAi/WorkersAiImageReader";
import { WorkersAiTranscriptionService } from "../adapter/external/workersAi/WorkersAiTranscriptionService";
import { JavaScriptDateClock } from "../adapter/external/JavaScriptDateClock";
import { DailyLimitedTranscriptionService } from "../adapter/external/workersAi/dailyLimitedTranscriptionService";
import { D1TranscriptionUsageRepository } from "../adapter/repository/d1/D1TranscriptionUsageRepository";
import { transcriptionDailyLimitSeconds } from "../domain/entity/transcriptionDailyLimit";
import type { AiRunner } from "../adapter/external/workersAi/workersAiRunner";
import type { ContentAiPorts } from "../adapter/entry-points/api/contentRoutes";
import {
	ReferenceVideoImageReader,
	ReferenceVideoTranscriptionService,
} from "../adapter/external/workersAi/referenceVideoPorts";
import type { WorkerEnv } from "./env";

export const createClipDependencies = (env: WorkerEnv) => {
	const files = new R2FileStorage(env.MEDIA);
	const ai: AiRunner = {
		run: (model, input) => env.AI.run(model as never, input as never),
	};
	return {
		clock: new JavaScriptDateClock(),
		files,
		sourceMedia: new D1SourceMediaRepository(env.DB),
		audioChunks: new D1SourceMediaAudioChunkRepository(env.DB),
		frames: new D1SourceMediaFrameRepository(env.DB),
		transcriptSegments: new D1TranscriptSegmentRepository(env.DB),
		generationWindows: new D1ClipGenerationWindowRepository(env.DB),
		clipCandidates: new D1ClipCandidateRepository(env.DB),
		subtitleDrafts: new D1ClipSubtitleDraftRepository(env.DB),
		checks: new D1ClipCandidateCheckRepository(env.DB),
		exportJobs: new D1ClipExportJobRepository(env.DB),
		mediaData: new D1SourceMediaDataRepository(env.DB),
		stale: new D1StaleProcessingRepository(env.DB),
		styleGuides: new D1StyleGuideReader(env.DB),
		styleGuideRecords: new D1StyleGuideRepository(env.DB),
		tenantUserOrganizations: new D1TenantUserOrganizationRepository(env.DB),
		transcription: new DailyLimitedTranscriptionService({
			inner: new WorkersAiTranscriptionService(ai, files),
			usage: new D1TranscriptionUsageRepository(env.DB),
			clock: new JavaScriptDateClock(),
			limitSeconds: transcriptionDailyLimitSeconds(
				env.TRANSCRIPTION_DAILY_LIMIT_MINUTES ?? null,
			),
		}),
		candidateGenerator: new WorkersAiClipCandidateGenerator(ai),
		imageReader: new WorkersAiImageReader(ai, files),
		queue: new CloudflareClipJobQueue(env.CLIP_QUEUE),
	};
};

export type ClipDependencies = ReturnType<typeof createClipDependencies>;

export const createContentAiPorts = (env: WorkerEnv): ContentAiPorts => {
	const deps = createClipDependencies(env);
	return {
		imageReader: new ReferenceVideoImageReader(
			env.DB,
			deps.files,
			deps.imageReader,
		),
		transcriptionService: new ReferenceVideoTranscriptionService(
			env.DB,
			deps.transcription,
		),
	};
};
