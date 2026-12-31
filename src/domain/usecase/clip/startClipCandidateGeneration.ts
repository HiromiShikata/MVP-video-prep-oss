import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipJobQueue } from "../adapter-interface/external/ClipJobQueue";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	expireStaleMedia,
	nowIso,
	queuedProcessingState,
} from "./staleProcessing";

export const startClipCandidateGeneration = async (
	deps: { sourceMedia: SourceMediaRepository; queue: ClipJobQueue },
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
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const now = input.now ?? nowIso();
	const current = expireStaleMedia(media, now);
	const kind = current.processingState.kind;
	if (kind !== "completed" && kind !== "processing") {
		return fail({ reason: "not_processable" });
	}
	const next: SourceMedia = {
		...current,
		processingState: queuedProcessingState(now),
	};
	await deps.sourceMedia.save(next);
	await deps.queue.send({
		kind: "continue",
		tenantId: media.tenantId,
		sourceMediaId: media.id,
	});
	return succeed(next);
};
