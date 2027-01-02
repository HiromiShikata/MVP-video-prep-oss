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
import {
	organizationIdsOfMedia,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";
import {
	expireStaleMedia,
	nowIso,
	queuedProcessingState,
	stageOf,
} from "./staleProcessing";

export const startTranscription = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
		audioChunks: SourceMediaAudioChunkRepository;
		queue: ClipJobQueue;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		now?: string;
	},
): Promise<DomainResult<SourceMedia, ClipUseCaseError>> => {
	const now = input.now ?? nowIso();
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
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const current = expireStaleMedia(media, now);
	const continueJob = () =>
		deps.queue.send({
			kind: "continue",
			tenantId: current.tenantId,
			sourceMediaId: current.id,
		});
	if (current.processingState.kind === "processing") {
		const touched: SourceMedia = {
			...current,
			processingState: queuedProcessingState(
				now,
				stageOf(current.processingState),
			),
		};
		await deps.sourceMedia.save(touched);
		await continueJob();
		return succeed(touched);
	}
	const chunks = await deps.audioChunks.findAll(current.tenantId, current.id);
	if (!isAudioChunkSetComplete(chunks, current.durationSeconds)) {
		return fail({ reason: "audio_incomplete" });
	}
	const started = startedState(current.processingState, now);
	if (!started.ok) {
		return fail({ reason: "not_processable" });
	}
	const next: SourceMedia = { ...current, processingState: started.value };
	await deps.sourceMedia.save(next);
	await continueJob();
	return succeed(next);
};

const startedState = (
	state: ProcessingState,
	now: string,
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
		? succeed(
				queuedProcessingState(now, {
					kind: "withStage",
					stage: "transcript",
				}),
			)
		: fail({ reason: "invalid_transition" });
};
