import type {
	ProcessingStage,
	ProcessingState,
} from "../../entity/processingState";
import type { SourceMedia } from "../../entity/sourceMedia";
import { type DomainResult, succeed } from "../../result";
import type { StaleProcessingRepository } from "../adapter-interface/repository/StaleProcessingRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";

export const CLIP_STALE_PROCESSING_MS = 30 * 60 * 1000;

export const CLIP_STALE_REASON =
	"Processing made no progress for 30 minutes. Run it again.";

export const nowIso = (): string => new Date().toISOString();

export const stageOf = (state: ProcessingState): ProcessingStage | undefined =>
	state.kind === "processing" || state.kind === "failed"
		? state.stage
		: undefined;

export const queuedProcessingState = (
	now: string,
	stage?: ProcessingStage,
): ProcessingState =>
	stage === undefined
		? { kind: "processing", queuedAt: now }
		: { kind: "processing", queuedAt: now, stage };

export const staleCutoffIso = (now: string): string =>
	new Date(Date.parse(now) - CLIP_STALE_PROCESSING_MS).toISOString();

export const isStaleProcessing = (
	state: ProcessingState,
	now: string,
): boolean =>
	state.kind === "processing" &&
	state.queuedAt !== undefined &&
	state.queuedAt < staleCutoffIso(now);

export const expireStaleMedia = (
	media: SourceMedia,
	now: string,
): SourceMedia =>
	isStaleProcessing(media.processingState, now)
		? {
				...media,
				processingState: {
					kind: "failed",
					reason: CLIP_STALE_REASON,
					reasonCode: "stale",
					...(stageOf(media.processingState) === undefined
						? {}
						: { stage: stageOf(media.processingState) }),
				},
			}
		: media;

export const failStaleProcessing = async (
	deps: {
		sourceMedia: Pick<SourceMediaRepository, "findById" | "save">;
		stale: StaleProcessingRepository;
	},
	input: { now: string },
): Promise<
	DomainResult<{ failedSourceMediaIds: readonly string[] }, never>
> => {
	const candidates = await deps.stale.findStaleProcessing(
		staleCutoffIso(input.now),
	);
	const failedSourceMediaIds: string[] = [];
	for (const candidate of candidates) {
		const media = await deps.sourceMedia.findById(
			candidate.tenantId,
			candidate.sourceMediaId,
		);
		if (!media) {
			continue;
		}
		const expired = expireStaleMedia(media, input.now);
		if (expired === media) {
			continue;
		}
		await deps.sourceMedia.save(expired);
		console.warn("clip processing marked failed after no progress", {
			tenantId: media.tenantId,
			sourceMediaId: media.id,
			queuedAt:
				media.processingState.kind === "processing"
					? media.processingState.queuedAt
					: undefined,
		});
		failedSourceMediaIds.push(media.id);
	}
	return succeed({ failedSourceMediaIds });
};
