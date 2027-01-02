import type { MediaOrganizationDependencies } from "./mediaOrganizations";
import type { ClipCandidate } from "../../entity/clipCandidate";
import type {
	ClipSubtitleDraft,
	ClipSubtitleLine,
	SubtitleLineError,
	SubtitleLineInput,
} from "../../entity/clipSubtitle";
import { validateSubtitleLines } from "../../entity/clipSubtitle";
import type { PermissionActor } from "../../entity/permissionDecision";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type {
	ClipSubtitleDraftRepository,
	ClipSubtitleDraftWithLines,
} from "../adapter-interface/repository/ClipSubtitleDraftRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { TranscriptSegmentRepository } from "../adapter-interface/repository/TranscriptSegmentRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { loadCandidateForAccess } from "./clipCandidates";

export type ClipSubtitleView = {
	clipCandidate: ClipCandidate;
	draft: ClipSubtitleDraft | null;
	lines: readonly ClipSubtitleLine[];
};

export type ClipSubtitleDependencies = {
	sourceMedia: SourceMediaRepository;
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	transcriptSegments: Pick<TranscriptSegmentRepository, "findAll">;
};

const viewOf = (
	candidate: ClipCandidate,
	stored: ClipSubtitleDraftWithLines | null,
): ClipSubtitleView => ({
	clipCandidate: candidate,
	draft: stored?.draft ?? null,
	lines: stored?.lines ?? [],
});

export const getClipSubtitles = async (
	deps: ClipSubtitleDependencies,
	input: { actor: PermissionActor; tenantId: string; clipCandidateId: string },
): Promise<DomainResult<ClipSubtitleView, ClipUseCaseError>> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "clip_subtitle",
			operation: "view",
		},
	);
	if (!loaded.ok) {
		return loaded;
	}
	const stored = await deps.subtitleDrafts.findByClipCandidate(
		input.tenantId,
		input.clipCandidateId,
	);
	return succeed(viewOf(loaded.value.candidate, stored));
};

export const createClipSubtitleDraft = async (
	deps: ClipSubtitleDependencies,
	input: { actor: PermissionActor; tenantId: string; clipCandidateId: string },
): Promise<
	DomainResult<{ created: boolean; view: ClipSubtitleView }, ClipUseCaseError>
> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "clip_subtitle",
			operation: "edit",
		},
	);
	if (!loaded.ok) {
		return loaded;
	}
	const { candidate } = loaded.value;
	if (candidate.status !== "adopted") {
		return fail({ reason: "candidate_not_adopted" });
	}
	const existing = await deps.subtitleDrafts.findByClipCandidate(
		input.tenantId,
		candidate.id,
	);
	if (existing) {
		return succeed({ created: false, view: viewOf(candidate, existing) });
	}
	const segments = await deps.transcriptSegments.findAll(
		input.tenantId,
		candidate.sourceMediaId,
	);
	const clipStartMs = candidate.startSeconds * 1000;
	const clipEndMs = candidate.endSeconds * 1000;
	const lines: SubtitleLineInput[] = segments
		.filter(
			(segment) => segment.endMs > clipStartMs && segment.startMs < clipEndMs,
		)
		.map((segment) => ({
			startMs: Math.max(clipStartMs, segment.startMs) - clipStartMs,
			endMs: Math.min(clipEndMs, segment.endMs) - clipStartMs,
			text: segment.text.trim(),
		}))
		.filter((line) => line.endMs > line.startMs && line.text !== "");
	const stored = await saveDraft(deps, input.tenantId, candidate.id, lines);
	return succeed({ created: true, view: viewOf(candidate, stored) });
};

const subtitleLineErrorDetail = (
	errors: readonly SubtitleLineError[],
): string => JSON.stringify(errors);

export const replaceClipSubtitles = async (
	deps: ClipSubtitleDependencies,
	input: {
		actor: PermissionActor;
		tenantId: string;
		clipCandidateId: string;
		lines: readonly SubtitleLineInput[];
	},
): Promise<DomainResult<ClipSubtitleView, ClipUseCaseError>> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "clip_subtitle",
			operation: "edit",
		},
	);
	if (!loaded.ok) {
		return loaded;
	}
	const { candidate } = loaded.value;
	const valid = validateSubtitleLines(input.lines);
	if (!valid.ok) {
		return fail({
			reason: "invalid_input",
			detail: subtitleLineErrorDetail(valid.error.errors),
		});
	}
	const clipDurationMs = (candidate.endSeconds - candidate.startSeconds) * 1000;
	const outOfClip = input.lines.findIndex(
		(line) => line.endMs > clipDurationMs,
	);
	if (outOfClip >= 0) {
		return fail({
			reason: "invalid_input",
			detail: `line_${outOfClip + 1}_beyond_clip`,
		});
	}
	const stored: ClipSubtitleDraftWithLines = await saveDraft(
		deps,
		input.tenantId,
		candidate.id,
		input.lines,
	);
	return succeed(viewOf(candidate, stored));
};

const saveDraft = async (
	deps: ClipSubtitleDependencies,
	tenantId: string,
	clipCandidateId: string,
	inputLines: readonly SubtitleLineInput[],
): Promise<ClipSubtitleDraftWithLines> => {
	const draftId = `${clipCandidateId}-subtitles`;
	const value: ClipSubtitleDraftWithLines = {
		tenantId,
		draft: { id: draftId, clipCandidateId, status: "draft" },
		lines: inputLines.map((line, index) => ({
			id: `${draftId}-l${index + 1}`,
			subtitleDraftId: draftId,
			startMs: line.startMs,
			endMs: line.endMs,
			text: line.text,
		})),
	};
	await deps.subtitleDrafts.save(value);
	return value;
};
