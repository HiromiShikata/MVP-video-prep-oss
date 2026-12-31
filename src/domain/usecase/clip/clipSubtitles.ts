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
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { loadCandidateForAccess } from "./clipCandidates";

export type ClipSubtitleView = {
	draft: ClipSubtitleDraft | null;
	lines: readonly ClipSubtitleLine[];
};

export type ClipSubtitleDependencies = {
	sourceMedia: SourceMediaRepository;
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
};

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
	return succeed({ draft: stored?.draft ?? null, lines: stored?.lines ?? [] });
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
	return succeed({ draft: stored.draft, lines: stored.lines });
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
