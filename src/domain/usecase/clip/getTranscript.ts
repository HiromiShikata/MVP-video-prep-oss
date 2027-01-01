import type { PermissionActor } from "../../entity/permissionDecision";
import type { ProcessingState } from "../../entity/processingState";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
import { fail, succeed, type DomainResult } from "../../result";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { TranscriptSegmentRepository } from "../adapter-interface/repository/TranscriptSegmentRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	organizationIdsOfMedia,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";
import { expireStaleMedia, nowIso } from "./staleProcessing";

export type TranscriptView = {
	processingState: ProcessingState;
	segments: readonly TranscriptSegment[];
};

export const getTranscript = async (
	deps: {
		sourceMedia: SourceMediaRepository;
		transcriptSegments: TranscriptSegmentRepository;
		tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		now?: string;
	},
): Promise<DomainResult<TranscriptView, ClipUseCaseError>> => {
	const loaded = await deps.sourceMedia.findById(
		input.tenantId,
		input.sourceMediaId,
	);
	if (!loaded) {
		return fail({ reason: "not_found" });
	}
	const media = expireStaleMedia(loaded, input.now ?? nowIso());
	if (media !== loaded) {
		await deps.sourceMedia.save(media);
	}
	const allowed = permitMediaAccess({
		actor: input.actor,
		tenantId: input.tenantId,
		permissionCode: "media",
		operation: "view",
		createdByTenantUserId: media.registeredByTenantUserId,
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	const segments = await deps.transcriptSegments.findAll(
		input.tenantId,
		media.id,
	);
	return succeed({ processingState: media.processingState, segments });
};
