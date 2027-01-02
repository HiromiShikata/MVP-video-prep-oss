import { type DomainResult, fail, succeed } from "../result";

export type StyleGuideReferenceVideo = {
	id: string;
	styleGuideId: string;
	fileKey: string;
	durationSeconds: number;
	kind: "finished";
	contentType?: string;
	fileName?: string | null;
};

export const createStyleGuideReferenceVideo = (
	input: StyleGuideReferenceVideo,
): DomainResult<
	StyleGuideReferenceVideo,
	{ reason: "duration_not_positive" }
> =>
	input.durationSeconds > 0
		? succeed(input)
		: fail({ reason: "duration_not_positive" });
