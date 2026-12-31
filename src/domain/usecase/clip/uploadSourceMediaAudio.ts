import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaAudioChunkRepository } from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaFrameRepository } from "../adapter-interface/repository/SourceMediaFrameRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import {
	AUDIO_CHUNK_MAX_BYTES,
	AUDIO_CHUNK_SECONDS,
	FRAME_MAX_BYTES,
} from "./clipConstants";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	organizationIdsOfMedia,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";

export type AudioFrameOwner = {
	tenantId: string;
	id: string;
	durationSeconds: number;
	keyPrefix: string;
};

type UploadDependencies = {
	sourceMedia: SourceMediaRepository;
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	files: FileStorage;
};

export const sourceMediaOwner = (media: SourceMedia): AudioFrameOwner => ({
	tenantId: media.tenantId,
	id: media.id,
	durationSeconds: media.durationSeconds,
	keyPrefix: `tenants/${media.tenantId}/source-media/${media.id}/`,
});

const loadRegisteredMedia = async (
	deps: UploadDependencies,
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
		organizationIds: await organizationIdsOfMedia(deps, media),
	});
	if (!allowed) {
		return fail({ reason: "forbidden" });
	}
	if (media.processingState.kind === "processing") {
		return fail({ reason: "not_processable" });
	}
	return succeed(media);
};

const isWav = (bytes: Uint8Array): boolean =>
	bytes.length >= 12 &&
	String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
	String.fromCharCode(...bytes.subarray(8, 12)) === "WAVE";

const frameExtension = (bytes: Uint8Array): "png" | "jpg" | null => {
	if (
		bytes[0] === 0x89 &&
		bytes[1] === 0x50 &&
		bytes[2] === 0x4e &&
		bytes[3] === 0x47
	) {
		return "png";
	}
	if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
		return "jpg";
	}
	return null;
};

export const storeAudioChunk = async (
	deps: { files: FileStorage; audioChunks: SourceMediaAudioChunkRepository },
	owner: AudioFrameOwner,
	input: {
		chunkIndex: number;
		startMs: number;
		durationMs: number;
		bytes: Uint8Array;
	},
): Promise<DomainResult<{ chunkIndex: number }, ClipUseCaseError>> => {
	const chunkCount = Math.ceil(owner.durationSeconds / AUDIO_CHUNK_SECONDS);
	const chunkMs = AUDIO_CHUNK_SECONDS * 1000;
	if (
		!Number.isInteger(input.chunkIndex) ||
		input.chunkIndex < 0 ||
		input.chunkIndex >= chunkCount
	) {
		return fail({ reason: "invalid_input", detail: "chunk_index" });
	}
	if (input.startMs !== input.chunkIndex * chunkMs) {
		return fail({ reason: "invalid_input", detail: "start_ms" });
	}
	if (
		!Number.isInteger(input.durationMs) ||
		input.durationMs <= 0 ||
		input.durationMs > chunkMs ||
		input.startMs + input.durationMs > owner.durationSeconds * 1000 + 1000
	) {
		return fail({ reason: "invalid_input", detail: "duration_ms" });
	}
	if (input.bytes.length === 0 || input.bytes.length > AUDIO_CHUNK_MAX_BYTES) {
		return fail({ reason: "invalid_input", detail: "audio_size" });
	}
	if (!isWav(input.bytes)) {
		return fail({ reason: "invalid_input", detail: "audio_format" });
	}
	const fileKey = `${owner.keyPrefix}audio/${input.chunkIndex}.wav`;
	await deps.files.put(fileKey, input.bytes);
	await deps.audioChunks.save({
		tenantId: owner.tenantId,
		sourceMediaId: owner.id,
		chunkIndex: input.chunkIndex,
		fileKey,
		startMs: input.startMs,
		durationMs: input.durationMs,
		status: { kind: "waiting" },
	});
	return succeed({ chunkIndex: input.chunkIndex });
};

export const frameFileKey = (
	owner: Pick<AudioFrameOwner, "keyPrefix">,
	atSeconds: number,
	extension: "png" | "jpg",
): string =>
	`${owner.keyPrefix}frames/${Math.round(atSeconds * 1000)}.${extension}`;

export const storeFrame = async (
	deps: { files: FileStorage; frames: SourceMediaFrameRepository },
	owner: AudioFrameOwner,
	input: { atSeconds: number; bytes: Uint8Array },
): Promise<DomainResult<{ atSeconds: number }, ClipUseCaseError>> => {
	if (
		!Number.isFinite(input.atSeconds) ||
		input.atSeconds < 0 ||
		input.atSeconds > owner.durationSeconds
	) {
		return fail({ reason: "invalid_input", detail: "at_seconds" });
	}
	if (input.bytes.length === 0 || input.bytes.length > FRAME_MAX_BYTES) {
		return fail({ reason: "invalid_input", detail: "frame_size" });
	}
	const extension = frameExtension(input.bytes);
	if (extension === null) {
		return fail({ reason: "invalid_input", detail: "frame_format" });
	}
	const fileKey = frameFileKey(owner, input.atSeconds, extension);
	await deps.files.put(fileKey, input.bytes);
	await deps.frames.save({
		tenantId: owner.tenantId,
		sourceMediaId: owner.id,
		atSeconds: input.atSeconds,
		fileKey,
	});
	return succeed({ atSeconds: input.atSeconds });
};

export const uploadSourceMediaAudioChunk = async (
	deps: UploadDependencies & { audioChunks: SourceMediaAudioChunkRepository },
	input: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		chunkIndex: number;
		startMs: number;
		durationMs: number;
		bytes: Uint8Array;
	},
): Promise<DomainResult<{ chunkIndex: number }, ClipUseCaseError>> => {
	const loaded = await loadRegisteredMedia(deps, input);
	if (!loaded.ok) {
		return loaded;
	}
	return storeAudioChunk(deps, sourceMediaOwner(loaded.value), input);
};

export const uploadSourceMediaFrame = async (
	deps: UploadDependencies & { frames: SourceMediaFrameRepository },
	input: {
		actor: PermissionActor;
		tenantId: string;
		sourceMediaId: string;
		atSeconds: number;
		bytes: Uint8Array;
	},
): Promise<DomainResult<{ atSeconds: number }, ClipUseCaseError>> => {
	const loaded = await loadRegisteredMedia(deps, input);
	if (!loaded.ok) {
		return loaded;
	}
	return storeFrame(deps, sourceMediaOwner(loaded.value), input);
};
