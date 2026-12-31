import type { PermissionActor } from "../../entity/permissionDecision";
import type { ProcessingState } from "../../entity/processingState";
import { transitionProcessingState } from "../../entity/processingState";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipJobQueue } from "../adapter-interface/external/ClipJobQueue";
import type { SourceMediaAudioChunkRepository } from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { isAudioChunkSetComplete } from "./audioChunkSet";
import { permitMediaAccess } from "./permitMediaAccess";

export const startTranscription = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		audioChunks: SourceMediaAudioChunkRepository;
		queue: ClipJobQueue;
	},
	input: { actor: PermissionActor; tenantId: string; sourceMediaId: string },
): Promise<DomainResult<SourceMedia, ClipUseCaseError>> => {
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		input.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	const allowed = permitMediaAccess({
		actor: input.actor,
		tenantId: input.tenantId,
		permissionCode: "media",
		operation: "register",
		createdByTenantUserId: media.registeredByTenantUserId,
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const continueJob = () =>
		deps.queue.send({
			kind: "continue",
			tenantId: media.tenantId,
			sourceMediaId: media.id,
		});
	if (media.processingState.kind === "processing") {
		await continueJob();
		return succeed(media);
	}
	const chunks = await deps.audioChunks.findAll(media.tenantId, media.id);
	if (!isAudioChunkSetComplete(chunks, media.durationSeconds)) {
		return fail({ reason: "audio_incomplete" });
	}
	const started = startedState(media.processingState);
	if (!started.ok) {
		return fail({ reason: "not_processable" });
	}
	const next: SourceMedia = { ...media, processingState: started.value };
	await deps.sourceMedia.save(next);
	await continueJob();
	return succeed(next);
};

const startedState = (
	state: ProcessingState,
): DomainResult<ProcessingState, { reason: "invalid_transition" }> => {
	const retried =
		state.kind === "failed"
			? transitionProcessingState(state, { type: "retry" })
			: succeed(state);
	if (!retried.ok) {
		return fail({ reason: "invalid_transition" });
	}
	const started = transitionProcessingState(retried.value, { type: "start" });
	return started.ok
		? succeed(started.value)
		: fail({ reason: "invalid_transition" });
};
