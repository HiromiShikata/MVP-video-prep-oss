import { transitionProcessingState } from "../../entity/processingState";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";

export const CLIP_JOB_FAILED_REASON =
	"Processing failed after retries. Run it again.";

export const failClipJob = async (
	deps: { sourceMedia: SourceMediaRepository },
	input: { tenantId: string; sourceMediaId: string; reason?: string },
): Promise<SourceMedia | null> => {
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		input.sourceMediaId,
	);
	if (media?.processingState.kind !== "processing") {
		return media;
	}
	const failed = transitionProcessingState(media.processingState, {
		type: "fail",
		reason: input.reason ?? CLIP_JOB_FAILED_REASON,
		reasonCode: "job_failed",
	});
	if (!failed.ok) {
		return media;
	}
	const next: SourceMedia = { ...media, processingState: failed.value };
	await deps.sourceMedia.save(next);
	return next;
};
