import type { MediaOrganizationDependencies } from "./mediaOrganizations";
import type { ClipCandidate } from "../../entity/clipCandidate";
import type {
	ClipCheckRow,
	ClipObservation,
	ClipCheckRun,
} from "../../entity/clipCandidateCheck";
import { judgeCheckVerdict } from "../../entity/clipCandidateCheck";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuide } from "../../entity/styleGuide";
import type {
	StyleGuideRule,
	StyleRuleValue,
	SubtitlePosition,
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
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	styleGuides: Pick<StyleGuideRepository, "findRules">;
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

/** The style guide a check uses when none is named: the most recently updated one the actor can view. */
export const latestStyleGuide = (
	visibleStyleGuides: readonly StyleGuide[],
): StyleGuide | null =>
	visibleStyleGuides.reduce<StyleGuide | null>(
		(latest, guide) =>
			latest === null || guide.updatedAt > latest.updatedAt ? guide : latest,
		null,
	);

const checkItemOrder: Record<StyleRuleValue["itemCode"], number> = {
	duration: 0,
	subtitle_position: 1,
	subtitle_chars_per_line: 2,
};

/**
 * Puts the check rows in the order the screens list the items (duration,
 * subtitle position, characters per line), whatever order the store returns.
 */
export const orderCheckItems = <
	T extends { check: { itemCode: StyleRuleValue["itemCode"] } },
>(
	items: readonly T[],
): T[] =>
	[...items].sort(
		(a, b) =>
			checkItemOrder[a.check.itemCode] - checkItemOrder[b.check.itemCode],
	);

/**
 * One row per check item, always all three: a registered item is judged by its
 * rule, an unregistered one is undecided and has no rule.
 */
export const checkRowsOf = (input: {
	candidateId: string;
	guideId: string;
	rules: readonly StyleGuideRule[];
	observation: ClipObservation;
}): ClipCheckRow[] =>
	orderCheckItems(
		(Object.keys(checkItemOrder) as StyleRuleValue["itemCode"][]).map(
			(itemCode) => {
				const rule =
					input.rules.find(
						(candidate) => candidate.value.itemCode === itemCode,
					) ?? null;
				return {
					check: {
						id: `${input.candidateId}-${input.guideId}-${itemCode}`,
						clipCandidateId: input.candidateId,
						styleGuideId: input.guideId,
						itemCode,
						verdict: rule
							? judgeCheckVerdict(rule, input.observation)
							: "undecided",
					},
					rule: rule?.value ?? null,
					observation: input.observation,
				};
			},
		),
	);

/** What the checks screen shows: the candidate, the style guide the checks ran against, and the rows. */
export type ClipChecksView = {
	clipCandidate: ClipCandidate;
	styleGuide: { id: string; name: string } | null;
	items: readonly ClipCheckRow[];
};

export const runClipChecks = async (
	deps: ClipCheckDependencies,
	input: {
		actor: PermissionActor;
		tenantId: string;
		clipCandidateId: string;
		styleGuideId?: string;
		visibleStyleGuides: readonly StyleGuide[];
	},
): Promise<DomainResult<ClipChecksView, ClipUseCaseError>> => {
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
	const guide =
		input.styleGuideId === undefined
			? latestStyleGuide(input.visibleStyleGuides)
			: (input.visibleStyleGuides.find(
					(styleGuide) => styleGuide.id === input.styleGuideId,
				) ?? null);
	if (!guide) {
		return fail({
			reason:
				input.styleGuideId === undefined ? "style_guide_missing" : "not_found",
		});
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
	const items: ClipCheckRow[] = checkRowsOf({
		candidateId: candidate.id,
		guideId: guide.id,
		rules,
		observation,
	});
	const run: ClipCheckRun = {
		styleGuide: { id: guide.id, name: guide.name },
		items,
	};
	await deps.checks.replaceForClipCandidate(input.tenantId, candidate.id, run);
	return succeed({ clipCandidate: candidate, ...run });
};

export const listClipChecks = async (
	deps: Pick<
		ClipCheckDependencies,
		"sourceMedia" | "clipCandidates" | "tenantUserOrganizations"
	> & {
		checks: Pick<ClipCandidateCheckRepository, "findRunByClipCandidate">;
	},
	input: {
		actor: PermissionActor;
		tenantId: string;
		clipCandidateId: string;
		visibleStyleGuides: readonly StyleGuide[];
	},
): Promise<DomainResult<ClipChecksView, ClipUseCaseError>> => {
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
	const run = await deps.checks.findRunByClipCandidate(
		input.tenantId,
		input.clipCandidateId,
	);
	const fallback = latestStyleGuide(input.visibleStyleGuides);
	return succeed({
		clipCandidate: loaded.value.candidate,
		styleGuide:
			run?.styleGuide ??
			(fallback ? { id: fallback.id, name: fallback.name } : null),
		items: orderCheckItems(run?.items ?? []),
	});
};
