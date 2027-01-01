import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import { fail, succeed, type DomainResult } from "../../result";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaAudioChunkRepository } from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaFrameRepository } from "../adapter-interface/repository/SourceMediaFrameRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import {
	type AudioFrameOwner,
	storeAudioChunk,
	storeFrame,
} from "./uploadSourceMediaAudio";
import { permitMediaAccess } from "./permitMediaAccess";
import { resolveOrganizationIdsByTenantUser } from "../organizationScope";
import type { MediaOrganizationDependencies } from "./mediaOrganizations";

export const referenceVideoDerivedPrefix = (
	video: Pick<StyleGuideReferenceVideo, "fileKey">,
): string => `${video.fileKey}.derived/`;

export const referenceVideoOwner = (
	tenantId: string,
	video: StyleGuideReferenceVideo,
): AudioFrameOwner => ({
	tenantId,
	id: video.id,
	durationSeconds: video.durationSeconds,
	keyPrefix: referenceVideoDerivedPrefix(video),
});

const loadEditableReferenceVideo = async (
	deps: MediaOrganizationDependencies & {
		styleGuides: Pick<StyleGuideRepository, "findById" | "findReferenceVideo">;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
	},
): Promise<DomainResult<StyleGuideReferenceVideo, ClipUseCaseError>> => {
	const guide = await deps.styleGuides.findById(
		input.tenantId,
		input.styleGuideId,
	);
	if (!guide) {
		return fail({ reason: "not_found" });
	}
	const video = await deps.styleGuides.findReferenceVideo(
		input.styleGuideId,
		input.referenceVideoId,
	);
	if (!video) {
		return fail({ reason: "not_found" });
	}
	const registrantId = guide.createdByTenantUserId ?? null;
	const organizationIds =
		registrantId === null
			? []
			: ((
					await resolveOrganizationIdsByTenantUser(
						{ tenantUserOrganizations: deps.tenantUserOrganizations },
						{ tenantUserIds: [registrantId] },
					)
				).get(registrantId) ?? []);
	const allowed = permitMediaAccess({
		actor: input.actor,
		tenantId: input.tenantId,
		permissionCode: "style_guide",
		operation: "edit",
		createdByTenantUserId: registrantId,
		organizationIds,
	});
	return allowed ? succeed(video) : fail({ reason: "forbidden" });
};

export const uploadReferenceVideoAudioChunk = async (
	deps: MediaOrganizationDependencies & {
		styleGuides: Pick<StyleGuideRepository, "findById" | "findReferenceVideo">;
		files: FileStorage;
		audioChunks: SourceMediaAudioChunkRepository;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		chunkIndex: number;
		startMs: number;
		durationMs: number;
		bytes: Uint8Array;
	},
): Promise<DomainResult<{ chunkIndex: number }, ClipUseCaseError>> => {
	const video = await loadEditableReferenceVideo(deps, input);
	if (!video.ok) {
		return video;
	}
	return storeAudioChunk(
		deps,
		referenceVideoOwner(input.tenantId, video.value),
		input,
	);
};

export const uploadReferenceVideoFrame = async (
	deps: MediaOrganizationDependencies & {
		styleGuides: Pick<StyleGuideRepository, "findById" | "findReferenceVideo">;
		files: FileStorage;
		frames: SourceMediaFrameRepository;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		atSeconds: number;
		bytes: Uint8Array;
	},
): Promise<DomainResult<{ atSeconds: number }, ClipUseCaseError>> => {
	const video = await loadEditableReferenceVideo(deps, input);
	if (!video.ok) {
		return video;
	}
	return storeFrame(
		deps,
		referenceVideoOwner(input.tenantId, video.value),
		input,
	);
};
