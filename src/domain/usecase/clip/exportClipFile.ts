import type { ClipExportJob } from "../../entity/clipExportJob";
import {
	buildClipTableCsv,
	buildSubtitleSrt,
} from "../../entity/clipExportJob";
import type { ClipSubtitleLine } from "../../entity/clipSubtitle";
import type { ClipCandidate } from "../../entity/clipCandidate";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { ClipSubtitleDraftRepository } from "../adapter-interface/repository/ClipSubtitleDraftRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";

export type ExportClipFileDependencies = {
	sourceMedia: SourceMediaRepository;
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	exportJobs: ClipExportJobRepository;
	files: FileStorage;
};

export type ExportedClipFile = {
	fileName: string;
	contentType: string;
	body: string;
};

export type ExportClipFileInput =
	| { format: "srt"; clipCandidateId: string }
	| { format: "csv"; sourceMediaId: string };

const exportAccessAllowed = (
	actor: PermissionActor,
	tenantId: string,
	media: SourceMedia,
): boolean =>
	permitMediaAccess({
		actor,
		tenantId,
		permissionCode: "export",
		operation: "execute",
		createdByTenantUserId: media.registeredByTenantUserId,
	});

const buildCsv = (candidates: readonly ClipCandidate[]): string =>
	buildClipTableCsv(
		candidates.map((candidate, index) => ({
			number: index + 1,
			title: candidate.title,
			startSeconds: candidate.startSeconds,
			endSeconds: candidate.endSeconds,
			reason: candidate.reason,
		})),
	);

const srtFor = (
	lines: readonly ClipSubtitleLine[],
): DomainResult<string, ClipUseCaseError> => {
	const built = buildSubtitleSrt(lines);
	return built.ok
		? succeed(built.value)
		: fail({ reason: "invalid_input", detail: "subtitle_lines" });
};

export const exportClipFile = async (
	deps: ExportClipFileDependencies,
	input: {
		actor: PermissionActor;
		tenantId: string;
		exportJobId: string;
		request: ExportClipFileInput;
	},
): Promise<DomainResult<ExportedClipFile, ClipUseCaseError>> => {
	if (input.request.format === "srt") {
		return exportSrt(deps, input, input.request.clipCandidateId);
	}
	return exportCsv(deps, input, input.request.sourceMediaId);
};

const exportSrt = async (
	deps: ExportClipFileDependencies,
	input: { actor: PermissionActor; tenantId: string; exportJobId: string },
	clipCandidateId: string,
): Promise<DomainResult<ExportedClipFile, ClipUseCaseError>> => {
	const candidate = await deps.clipCandidates.findById(
		input.tenantId,
		clipCandidateId,
	);
	if (!candidate) {
		return fail({ reason: "not_found" });
	}
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		candidate.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	if (!exportAccessAllowed(input.actor, input.tenantId, media)) {
		return fail({ reason: "forbidden" });
	}
	if (candidate.status !== "adopted") {
		return fail({ reason: "candidate_not_adopted" });
	}
	const stored = await deps.subtitleDrafts.findByClipCandidate(
		input.tenantId,
		candidate.id,
	);
	const srt = srtFor(stored?.lines ?? []);
	if (!srt.ok) {
		return srt;
	}
	return saveExport(deps, input, media, {
		format: "srt",
		fileName: `${candidate.id}.srt`,
		contentType: "application/x-subrip; charset=utf-8",
		body: srt.value,
	});
};

const exportCsv = async (
	deps: ExportClipFileDependencies,
	input: { actor: PermissionActor; tenantId: string; exportJobId: string },
	sourceMediaId: string,
): Promise<DomainResult<ExportedClipFile, ClipUseCaseError>> => {
	const media = await deps.sourceMedia.findById(input.tenantId, sourceMediaId);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	if (!exportAccessAllowed(input.actor, input.tenantId, media)) {
		return fail({ reason: "forbidden" });
	}
	const adopted = (
		await deps.clipCandidates.findBySourceMedia(input.tenantId, media.id)
	)
		.filter((candidate) => candidate.status === "adopted")
		.sort((a, b) => a.startSeconds - b.startSeconds);
	return saveExport(deps, input, media, {
		format: "csv",
		fileName: `${media.id}-clips.csv`,
		contentType: "text/csv; charset=utf-8",
		body: buildCsv(adopted),
	});
};

const saveExport = async (
	deps: ExportClipFileDependencies,
	input: { tenantId: string; exportJobId: string },
	media: SourceMedia,
	file: ExportedClipFile & { format: "srt" | "csv" },
): Promise<DomainResult<ExportedClipFile, ClipUseCaseError>> => {
	const extension = file.format;
	const fileKey = `tenants/${input.tenantId}/exports/${input.exportJobId}.${extension}`;
	const bytes = new TextEncoder().encode(file.body);
	await deps.files.put(fileKey, bytes);
	const job: ClipExportJob = {
		id: input.exportJobId,
		tenantId: input.tenantId,
		format: file.format,
		status: { kind: "completed" },
		fileKey,
	};
	await deps.exportJobs.save({ job, sourceMediaId: media.id });
	return succeed({
		fileName: file.fileName,
		contentType: file.contentType,
		body: file.body,
	});
};
