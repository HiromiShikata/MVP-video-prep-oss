import { succeed, fail } from "../../result";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { PermissionGrantRepository } from "../adapter-interface/repository/PermissionGrantRepository";
import type { TranscriptionService } from "../adapter-interface/external/TranscriptionService";
import type { ImageReader } from "../adapter-interface/external/ImageReader";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
export const createDraftRulesFromReferenceVideo = async (
	d: {
		styleGuides: Pick<
			StyleGuideRepository,
			"findById" | "findReferenceVideo" | "saveRule"
		>;
		grants: PermissionGrantRepository;
		transcription: TranscriptionService;
		imageReader: ImageReader;
	},
	i: {
		actor: PermissionActor;
		tenantId: string;
		styleGuideId: string;
		referenceVideoId: string;
		newRuleId: () => string;
	},
) => {
	const gs = await d.grants.findByTenantUser(
		i.actor.tenantId,
		i.actor.tenantUserId,
	);
	if (
		!gs.some(
			(x) =>
				x.permissionCode === "style_guide" && x.operations.includes("edit"),
		)
	)
		return fail({ reason: "forbidden" as const });
	const g = await d.styleGuides.findById(i.tenantId, i.styleGuideId),
		v = await d.styleGuides.findReferenceVideo(
			i.styleGuideId,
			i.referenceVideoId,
		);
	if (!g || !v) return fail({ reason: "not_found" as const });
	const t = await d.transcription.transcribe({
		sourceMediaId: v.id,
		fileKey: v.fileKey,
	});
	if (!t.ok) return fail({ reason: "service_failed" as const });
	const o = await d.imageReader.readObservation({
		fileKey: v.fileKey,
		atSeconds: 0,
	});
	if (!o.ok) return fail({ reason: "service_failed" as const });
	const longest = t.value.reduce<TranscriptSegment | null>(
		(a, b) => (!a || b.text.length > a.text.length ? b : a),
		null,
	);
	const rules = [
		{ itemCode: "duration" as const, targetSeconds: o.value.durationSeconds },
		{
			itemCode: "subtitle_position" as const,
			position: o.value.subtitlePosition ?? ("bottom" as const),
		},
		{
			itemCode: "subtitle_chars_per_line" as const,
			maxCharsPerLine:
				o.value.maxSubtitleCharsPerLine ?? longest?.text.length ?? 1,
		},
	].map((value) => ({
		id: i.newRuleId(),
		styleGuideId: i.styleGuideId,
		status: "draft" as const,
		value,
	}));
	for (const r of rules) await d.styleGuides.saveRule(r);
	return succeed(rules);
};
