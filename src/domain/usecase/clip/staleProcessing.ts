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

export type ProcessingStageSelection =
	{ kind: "withStage"; stage: ProcessingStage } | { kind: "withoutStage" };

export const stageOf = (state: ProcessingState): ProcessingStageSelection =>
	state.kind === "processing" || state.kind === "failed"
		? typeof state.stage !== "string"
			? { kind: "withoutStage" }
			: { kind: "withStage", stage: state.stage }
		: { kind: "withoutStage" };

export const queuedProcessingState = (
	now: string,
	stage: ProcessingStageSelection,
): ProcessingState =>
	stage.kind === "withoutStage"
		? { kind: "processing", queuedAt: now }
		: { kind: "processing", queuedAt: now, stage: stage.stage };

export const staleCutoffIso = (now: string): string =>
	new Date(Date.parse(now) - CLIP_STALE_PROCESSING_MS).toISOString();

export const isStaleProcessing = (
	state: ProcessingState,
	now: string,
): boolean =>
	state.kind === "processing" &&
	typeof state.queuedAt === "string" &&
	state.queuedAt < staleCutoffIso(now);

export const expireStaleMedia = (
	media: SourceMedia,
	now: string,
): SourceMedia => {
	if (!isStaleProcessing(media.processingState, now)) {
		return media;
	}
	const stage = stageOf(media.processingState);
	return {
		...media,
		processingState:
			stage.kind === "withoutStage"
				? { kind: "failed", reason: CLIP_STALE_REASON, reasonCode: "stale" }
				: {
						kind: "failed",
						reason: CLIP_STALE_REASON,
						reasonCode: "stale",
						stage: stage.stage,
					},
	};
};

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
			...(media.processingState.kind === "processing" &&
			typeof media.processingState.queuedAt === "string"
				? { queuedAt: media.processingState.queuedAt }
				: {}),
		});
		failedSourceMediaIds.push(media.id);
	}
	return succeed({ failedSourceMediaIds });
};
