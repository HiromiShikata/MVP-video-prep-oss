import { fail, succeed } from "../../result";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRule } from "../../entity/styleGuideRule";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
import type { ImageReader } from "../adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../adapter-interface/external/TranscriptionService";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TenantUserOrganizationRepository } from "../adapter-interface/repository/TenantUserOrganizationRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import { organizationIdsFor } from "../helpers";
import { allowed } from "../helpers";

export const createDraftRulesFromReferenceVideo = async (
	d: {
		styleGuides: Pick<
			StyleGuideRepository,
			"findById" | "findReferenceVideo" | "saveRule"
		> & {
			findRules?: StyleGuideRepository["findRules"];
		};
		grants: PermissionGrantRepository;
		tenantUserOrganizations?: TenantUserOrganizationRepository;
		transcription: TranscriptionService;
		imageReader: ImageReader;
		files?: Pick<FileStorage, "head">;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		newRuleId: () => string;
	},
) => {
	const guide = await d.styleGuides.findById(i.tenantId, i.styleGuideId);
	const organizationIds = await organizationIdsFor(d.tenantUserOrganizations, [
		guide?.createdByTenantUserId ?? "",
	]);
	const video = await d.styleGuides.findReferenceVideo(
		i.styleGuideId,
		i.referenceVideoId,
	);
	if (!guide || !video) return fail({ reason: "not_found" as const });
	if (
		!(await allowed(
			i.actor,
			i.tenantId,
			"style_guide",
			"edit",
			d.grants,
			organizationIds.get(guide?.createdByTenantUserId ?? "") ?? [],
			guide.createdByTenantUserId ?? null,
		))
	)
		return fail({ reason: "forbidden" as const });
	if (d.files?.head && !(await d.files.head(video.fileKey)))
		return fail({ reason: "upload_incomplete" as const });
	const transcription = await d.transcription.transcribe({
		sourceMediaId: video.id,
		fileKey: video.fileKey,
		durationMs: video.durationSeconds * 1000,
	});
	if (!transcription.ok)
		return fail({
			reason: transcription.error.reason as
				| "service_failed"
				| "limit_reached"
				| "daily_limit_reached",
		});
	const observation = await d.imageReader.readObservation({
		fileKey: video.fileKey,
		atSeconds: 0,
	});
	if (!observation.ok)
		return fail({
			reason: observation.error.reason as "service_failed" | "limit_reached",
		});
	const longest = transcription.value.reduce<TranscriptSegment | null>(
		(current, segment) =>
			!current || segment.text.length > current.text.length ? segment : current,
		null,
	);
	const values: StyleGuideRule["value"][] = [
		{ itemCode: "duration", targetSeconds: observation.value.durationSeconds },
		{
			itemCode: "subtitle_position",
			position: observation.value.subtitlePosition ?? "bottom",
		},
		{
			itemCode: "subtitle_chars_per_line",
			maxCharsPerLine:
				observation.value.maxSubtitleCharsPerLine ?? longest?.text.length ?? 1,
		},
	];
	const existing = d.styleGuides.findRules
		? await d.styleGuides.findRules(i.styleGuideId)
		: [];
	const refreshed: StyleGuideRule[] = [];
	for (const value of values) {
		const sameKind = existing.find(
			(rule) => rule.value.itemCode === value.itemCode,
		);
		if (sameKind?.status === "confirmed") continue;
		const rule: StyleGuideRule = {
			id: sameKind?.id ?? i.newRuleId(),
			styleGuideId: i.styleGuideId,
			status: "draft",
			value,
		};
		await d.styleGuides.saveRule(rule);
		refreshed.push(rule);
	}
	return succeed(refreshed);
};
