import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipJobQueue } from "../adapter-interface/external/ClipJobQueue";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	organizationIdsOfMedia,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";
import {
	expireStaleMedia,
	nowIso,
	queuedProcessingState,
} from "./staleProcessing";

export const startClipCandidateGeneration = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
		clipCandidates: Pick<ClipCandidateRepository, "findBySourceMedia">;
		queue: ClipJobQueue;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		now?: string;
	},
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
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const now = input.now ?? nowIso();
	const current = expireStaleMedia(media, now);
	const state = current.processingState;
	if (state.kind === "processing") {
		return fail({ reason: "already_running" });
	}
	const rerunCandidates =
		state.kind === "failed" && state.stage === "candidates";
	if (state.kind !== "completed" && !rerunCandidates) {
		return fail({ reason: "not_processable" });
	}
	if (
		state.kind === "completed" &&
		(await deps.clipCandidates.findBySourceMedia(media.tenantId, media.id))
			.length > 0
	) {
		return fail({ reason: "candidates_exist" });
	}
	const next: SourceMedia = {
		...current,
		processingState: queuedProcessingState(now, {
			kind: "withStage",
			stage: "candidates",
		}),
	};
	await deps.sourceMedia.save(next);
	await deps.queue.send({
		kind: "continue",
		tenantId: media.tenantId,
		sourceMediaId: media.id,
	});
	return succeed(next);
};
