import { browserApiClient } from "../../../../api/browserApiClient";
import type { StyleGuideReferenceVideo } from "../../../../../../src/domain/entity/styleGuideReferenceVideo";

/**
 * `POST /api/tenants/{tenantId}/style-guides/{styleGuideId}/reference-videos`
 * with the video as the `file` part and the length in seconds as
 * `durationSeconds`. The request can be cancelled through the signal.
 */
export const registerStyleGuideReferenceVideo = (
	tenantId: string,
	styleGuideId: string,
	input: { file: File; durationSeconds: number },
	signal: AbortSignal,
): Promise<StyleGuideReferenceVideo> => {
	const form = new FormData();
	form.append("file", input.file);
	form.append("durationSeconds", String(input.durationSeconds));
	return browserApiClient.request<StyleGuideReferenceVideo>({
		method: "POST",
		path: `/api/tenants/${encodeURIComponent(tenantId)}/style-guides/${encodeURIComponent(styleGuideId)}/reference-videos`,
		rawBody: form,
		signal,
	});
};
