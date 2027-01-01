import type { ClipCandidate } from "../../entity/clipCandidate";
import { createClipCandidate } from "../../entity/clipCandidate";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { ProcessingFailureCode } from "../../entity/processingState";
import { transitionProcessingState } from "../../entity/processingState";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
import { type DomainResult, fail, succeed } from "../../result";
import type { ClipCandidateGenerator } from "../adapter-interface/external/ClipCandidateGenerator";
import type { TranscriptionService } from "../adapter-interface/external/TranscriptionService";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipGenerationWindowRepository } from "../adapter-interface/repository/ClipGenerationWindowRepository";
import type {
	SourceMediaAudioChunk,
	SourceMediaAudioChunkRepository,
} from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { TranscriptSegmentRepository } from "../adapter-interface/repository/TranscriptSegmentRepository";
import type { ClipJobQueue } from "../adapter-interface/external/ClipJobQueue";
import {
	expectedAudioChunkCount,
	TRANSCRIPT_WINDOW_MAX_CHARACTERS,
} from "./clipConstants";
import {
	externalFailureReason,
	externalFailureCode,
	failedProcessingState,
} from "./transcriptionFailure";
import { nowIso, queuedProcessingState, stageOf } from "./staleProcessing";
import { splitTranscriptWindows } from "./transcriptWindows";
import type { ClipUseCaseError } from "./ClipUseCaseError";

export type ContinueTranscriptionDependencies = {
	sourceMedia: SourceMediaRepository;
	audioChunks: SourceMediaAudioChunkRepository;
	transcriptSegments: TranscriptSegmentRepository;
	clipCandidates: ClipCandidateRepository;
	generationWindows: ClipGenerationWindowRepository;
	transcription: TranscriptionService;
	candidateGenerator: ClipCandidateGenerator;
	queue: ClipJobQueue;
};

export type ContinueTranscriptionOutcome =
	"skipped" | "chunk_transcribed" | "window_generated" | "completed" | "failed";

export const normalizeChunkSegments = (
	segments: readonly TranscriptSegment[],
	chunkDurationMs: number,
): DomainResult<readonly TranscriptSegment[], { reason: "invalid_output" }> => {
	const normalized: TranscriptSegment[] = [];
	for (const segment of segments) {
		if (
			!Number.isFinite(segment.startMs) ||
			!Number.isFinite(segment.endMs) ||
			segment.startMs < 0 ||
			segment.endMs <= segment.startMs
		) {
			return fail({ reason: "invalid_output" });
		}
		const text = segment.text.trim();
		if (segment.startMs >= chunkDurationMs || text === "") {
			continue;
		}
		normalized.push({
			startMs: segment.startMs,
			endMs: Math.min(segment.endMs, chunkDurationMs),
			text,
		});
	}
	return succeed(normalized);
};

const normalizeProposalCandidates = (input: {
	sourceMediaId: string;
	windowIndex: number;
	sourceDurationSeconds: number;
	proposals: readonly {
		startSeconds: number;
		endSeconds: number;
		title: string;
		reason: string;
	}[];
}): readonly ClipCandidate[] =>
	input.proposals.flatMap((proposal, proposalIndex) => {
		const created = createClipCandidate({
			id: `${input.sourceMediaId}-w${input.windowIndex}-p${proposalIndex}`,
			sourceMediaId: input.sourceMediaId,
			startSeconds: proposal.startSeconds,
			endSeconds: proposal.endSeconds,
			title: proposal.title,
			reason: proposal.reason,
			sourceDurationSeconds: input.sourceDurationSeconds,
		});
		if (created.ok) {
			return [created.value];
		}
		console.warn("clip proposal dropped as invalid", {
			sourceMediaId: input.sourceMediaId,
			windowIndex: input.windowIndex,
			proposalIndex,
			reason: created.error.reason,
		});
		return [];
	});

const saveMediaState = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
	processingState: SourceMedia["processingState"],
): Promise<void> => {
	await deps.sourceMedia.save({ ...media, processingState });
};

const failMedia = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
	reason: string,
	code: ProcessingFailureCode = "job_failed",
): Promise<ContinueTranscriptionOutcome> => {
	await saveMediaState(
		deps,
		media,
		failedProcessingState(media.processingState, reason, code),
	);
	return "failed";
};

const sendContinue = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
): Promise<void> => {
	await saveMediaState(
		deps,
		media,
		queuedProcessingState(nowIso(), stageOf(media.processingState)),
	);
	await deps.queue.send({
		kind: "continue",
		tenantId: media.tenantId,
		sourceMediaId: media.id,
	});
};

const failChunk = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
	chunk: SourceMediaAudioChunk,
	reason: string,
	code: ProcessingFailureCode,
): Promise<ContinueTranscriptionOutcome> => {
	await deps.audioChunks.save({
		...chunk,
		status: { kind: "failed", reason, reasonCode: code },
	});
	return failMedia(deps, media, reason, code);
};

const transcribePendingChunk = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
	chunk: SourceMediaAudioChunk,
): Promise<ContinueTranscriptionOutcome> => {
	const result = await deps.transcription.transcribe({
		sourceMediaId: media.id,
		fileKey: chunk.fileKey,
		durationMs: chunk.durationMs,
	});
	if (!result.ok) {
		return failChunk(
			deps,
			media,
			chunk,
			externalFailureReason(result.error),
			externalFailureCode(result.error),
		);
	}
	const normalized = normalizeChunkSegments(result.value, chunk.durationMs);
	if (!normalized.ok) {
		return failChunk(
			deps,
			media,
			chunk,
			"AI returned an invalid transcription. Run it again.",
			"invalid_transcription",
		);
	}
	await deps.transcriptSegments.replaceChunk(
		media.tenantId,
		media.id,
		chunk.chunkIndex,
		normalized.value.map((segment) => ({
			startMs: segment.startMs + chunk.startMs,
			endMs: segment.endMs + chunk.startMs,
			text: segment.text,
		})),
	);
	await deps.audioChunks.save({ ...chunk, status: { kind: "completed" } });
	await sendContinue(deps, media);
	return "chunk_transcribed";
};

const generateNextWindow = async (
	deps: ContinueTranscriptionDependencies,
	media: SourceMedia,
): Promise<ContinueTranscriptionOutcome> => {
	const segments = await deps.transcriptSegments.findAll(
		media.tenantId,
		media.id,
	);
	const windows = splitTranscriptWindows(
		segments,
		TRANSCRIPT_WINDOW_MAX_CHARACTERS,
	);
	const done = new Set(
		await deps.generationWindows.findDoneIndexes(media.tenantId, media.id),
	);
	const windowIndex = windows.findIndex((_window, index) => !done.has(index));
	const window = windows[windowIndex];
	if (windowIndex < 0 || window === undefined) {
		const completed = transitionProcessingState(media.processingState, {
			type: "complete",
		});
		if (!completed.ok) {
			return "skipped";
		}
		await saveMediaState(deps, media, completed.value);
		return "completed";
	}
	const generated = await deps.candidateGenerator.generate({
		transcript: window,
		sourceDurationSeconds: media.durationSeconds,
	});
	if (!generated.ok) {
		return failMedia(
			deps,
			media,
			externalFailureReason(generated.error),
			externalFailureCode(generated.error),
		);
	}
	const candidates = normalizeProposalCandidates({
		sourceMediaId: media.id,
		windowIndex,
		sourceDurationSeconds: media.durationSeconds,
		proposals: generated.value,
	});
	if (generated.value.length > 0 && candidates.length === 0) {
		return failMedia(
			deps,
			media,
			"AI returned no valid clip candidates. Run it again.",
		);
	}
	for (const candidate of candidates) {
		await deps.clipCandidates.insertIfAbsent(media.tenantId, candidate);
	}
	await deps.generationWindows.markDone(media.tenantId, media.id, windowIndex);
	await sendContinue(deps, media);
	return "window_generated";
};

export const continueTranscription = async (
	deps: ContinueTranscriptionDependencies,
	input: { tenantId: string; sourceMediaId: string },
): Promise<DomainResult<ContinueTranscriptionOutcome, ClipUseCaseError>> => {
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		input.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	if (media.processingState.kind !== "processing") {
		return succeed("skipped");
	}
	const chunks = [
		...(await deps.audioChunks.findAll(media.tenantId, media.id)),
	].sort((a, b) => a.chunkIndex - b.chunkIndex);
	const expected = expectedAudioChunkCount(media.durationSeconds);
	const complete =
		chunks.length === expected &&
		chunks.every((chunk, index) => chunk.chunkIndex === index);
	if (!complete) {
		return succeed(
			await failMedia(
				deps,
				media,
				"Audio chunks are incomplete.",
				"audio_incomplete",
			),
		);
	}
	const pending = chunks.find((chunk) => chunk.status.kind !== "completed");
	if (pending) {
		return succeed(await transcribePendingChunk(deps, media, pending));
	}
	const stage = stageOf(media.processingState);
	if (stage.kind === "withStage" && stage.stage === "transcript") {
		const completed = transitionProcessingState(media.processingState, {
			type: "complete",
		});
		if (completed.ok) {
			await saveMediaState(deps, media, completed.value);
		}
		return succeed(completed.ok ? "completed" : "skipped");
	}
	return succeed(await generateNextWindow(deps, media));
};
