import type {
	ClipCandidateCheck,
	ClipObservation,
} from "../../entity/clipCandidateCheck";
import { judgeCheckVerdict } from "../../entity/clipCandidateCheck";
import type { PermissionActor } from "../../entity/permissionDecision";
import type {
	SubtitlePosition,
	StyleGuideRule,
} from "../../entity/styleGuideRule";
import { fail, succeed, type DomainResult } from "../../result";
import type { SubtitlePositionReader } from "../adapter-interface/external/SubtitlePositionReader";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipSubtitleDraftRepository } from "../adapter-interface/repository/ClipSubtitleDraftRepository";
import type { SourceMediaFrameRepository } from "../adapter-interface/repository/SourceMediaFrameRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { loadCandidateForAccess } from "./clipCandidates";

export type ClipCheckDependencies = {
	sourceMedia: SourceMediaRepository;
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	styleGuides: Pick<StyleGuideRepository, "findById" | "findRules">;
	frames: SourceMediaFrameRepository;
	checks: ClipCandidateCheckRepository;
	imageReader: SubtitlePositionReader;
};

const longestLineCharacters = (
	lines: readonly { text: string }[],
): number | null =>
	lines.length === 0
		? null
		: Math.max(...lines.map((line) => [...line.text].length));

const subtitlePositionAt = async (
	deps: ClipCheckDependencies,
	tenantId: string,
	sourceMediaId: string,
	startSeconds: number,
): Promise<DomainResult<SubtitlePosition | null, ClipUseCaseError>> => {
	const frames = (await deps.frames.findAll(tenantId, sourceMediaId)).filter(
		(frame) => frame.atSeconds <= startSeconds,
	);
	const nearest = frames.at(-1);
	if (!nearest) {
		return succeed(null);
	}
	const read = await deps.imageReader.readSubtitlePosition({
		fileKey: nearest.fileKey,
	});
	return read.ok ? succeed(read.value) : fail({ reason: read.error.reason });
};

export const runClipChecks = async (
	deps: ClipCheckDependencies,
	input: {
		actor: PermissionActor;
		tenantId: string;
		clipCandidateId: string;
		styleGuideId: string;
	},
): Promise<DomainResult<readonly ClipCandidateCheck[], ClipUseCaseError>> => {
	const loaded = await loadCandidateForAccess(
		deps,
		input.tenantId,
		input.clipCandidateId,
		{
			actor: input.actor,
			permissionCode: "clip_subtitle",
			operation: "check",
		},
	);
	if (!loaded.ok) {
		return loaded;
	}
	const { candidate } = loaded.value;
	const guide = await deps.styleGuides.findById(
		input.tenantId,
		input.styleGuideId,
	);
	if (!guide) {
		return fail({ reason: "not_found" });
	}
	const rules: readonly StyleGuideRule[] = await deps.styleGuides.findRules(
		guide.id,
	);
	const stored = await deps.subtitleDrafts.findByClipCandidate(
		input.tenantId,
		candidate.id,
	);
	const position = rules.some(
		(rule) => rule.value.itemCode === "subtitle_position",
	)
		? await subtitlePositionAt(
				deps,
				input.tenantId,
				candidate.sourceMediaId,
				candidate.startSeconds,
			)
		: succeed(null);
	if (!position.ok) {
		return position;
	}
	const observation: ClipObservation = {
		durationSeconds: candidate.endSeconds - candidate.startSeconds,
		subtitlePosition: position.value,
		maxSubtitleCharsPerLine: longestLineCharacters(stored?.lines ?? []),
	};
	const checks: ClipCandidateCheck[] = rules.map((rule) => ({
		id: `${candidate.id}-${guide.id}-${rule.id}`,
		clipCandidateId: candidate.id,
		styleGuideId: guide.id,
		itemCode: rule.value.itemCode,
		verdict: judgeCheckVerdict(rule, observation),
	}));
	await deps.checks.replaceForStyleGuide(
		input.tenantId,
		candidate.id,
		guide.id,
		checks,
	);
	return succeed(checks);
};

export const listClipChecks = async (
	deps: Pick<
		ClipCheckDependencies,
		"sourceMedia" | "clipCandidates" | "checks"
	>,
	input: { actor: PermissionActor; tenantId: string; clipCandidateId: string },
): Promise<DomainResult<readonly ClipCandidateCheck[], ClipUseCaseError>> => {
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
	return loaded.ok
		? succeed(
				await deps.checks.findByClipCandidate(
					input.tenantId,
					input.clipCandidateId,
				),
			)
		: loaded;
};
