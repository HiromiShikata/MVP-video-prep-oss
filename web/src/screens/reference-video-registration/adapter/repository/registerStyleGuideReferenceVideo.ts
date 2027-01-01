import { browserApiClient } from "../../../../api/browserApiClient";
import type { StyleGuideReferenceVideo } from "../../../../../../src/domain/entity/styleGuideReferenceVideo";
import type { StyleGuideRule } from "../../../../../../src/domain/entity/styleGuideRule";
import { planUploadParts } from "../../../source-media-registration/domain/uploadParts";
import { exceedsSourceMediaLimit } from "../../../source-media-registration/domain/uploadLimits";
import {
	type AudioChunkPlan,
	planAudioChunks,
} from "../../../source-media-registration/domain/audioChunks";
import { extractAudioChunk } from "../../../source-media-registration/adapter/repository/extractAudio";
import { acceptedVideoContentTypeOf } from "../../../../format/videoFile";
import { captureFirstFrame } from "./captureFirstFrame";
import { ApiError, type ApiListResponse } from "../../../../api/apiClient";

/**
 * Registers a reference video of a style guide in the order the server
 * defines: `POST reference-videos` with the length as JSON, the file as
 * numbered parts (`upload-parts`, `upload-parts/{n}`, `upload-parts/complete`),
 * and then the audio of the video in chunks (`audio-chunks/{index}`). The
 * request can be cancelled through the signal.
 */
export const registerStyleGuideReferenceVideo = async (
	tenantId: string,
	styleGuideId: string,
	input: { file: File; durationSeconds: number },
	signal: AbortSignal,
): Promise<StyleGuideReferenceVideo> => {
	const contentType = acceptedVideoContentTypeOf(input.file);
	if (contentType === null) {
		throw new Error("The reference video is not an MP4 or MOV file");
	}
	// Refused before any request, so that nothing is registered for a file the server would refuse.
	if (exceedsSourceMediaLimit(input.file.size)) {
		throw new ApiError(413, "total_too_large");
	}
	const base = `/api/tenants/${encodeURIComponent(tenantId)}/style-guides/${encodeURIComponent(styleGuideId)}/reference-videos`;
	const created = await browserApiClient.request<StyleGuideReferenceVideo>({
		method: "POST",
		path: base,
		body: {
			durationSeconds: input.durationSeconds,
			contentType,
			fileName: input.file.name,
		},
		signal,
	});
	const videoPath = `${base}/${encodeURIComponent(created.id)}`;
	await browserApiClient.request({
		method: "POST",
		path: `${videoPath}/upload-parts`,
		signal,
	});
	for (const range of planUploadParts(input.file.size)) {
		await browserApiClient.request({
			method: "PUT",
			path: `${videoPath}/upload-parts/${range.partNumber}`,
			rawBody: input.file.slice(range.start, range.end),
			signal,
		});
	}
	await browserApiClient.request({
		method: "POST",
		path: `${videoPath}/upload-parts/complete`,
		signal,
	});
	for (const chunk of planAudioChunks(input.durationSeconds)) {
		await uploadAudioChunk(videoPath, chunk, input.file, signal);
	}
	const frame = await captureFirstFrame(input.file);
	await browserApiClient.request({
		method: "POST",
		path: `${videoPath}/frames?atSeconds=0`,
		rawBody: new Blob([frame.slice().buffer], { type: "image/png" }),
		signal,
	});
	return created;
};

/**
 * Starts the draft of the style guide rules from a registered reference video
 * (`POST .../reference-videos/{id}/draft-rules`) and returns the drafted rules.
 * A failure leaves the video registered, so the draft can be started again.
 */
export const startStyleGuideDraftRules = async (
	tenantId: string,
	styleGuideId: string,
	referenceVideoId: string,
	signal: AbortSignal,
): Promise<ReadonlyArray<StyleGuideRule>> => {
	const response = await browserApiClient.request<
		ApiListResponse<StyleGuideRule>
	>({
		method: "POST",
		path: `/api/tenants/${encodeURIComponent(tenantId)}/style-guides/${encodeURIComponent(styleGuideId)}/reference-videos/${encodeURIComponent(referenceVideoId)}/draft-rules`,
		signal,
	});
	return response.items;
};

const uploadAudioChunk = async (
	videoPath: string,
	chunk: AudioChunkPlan,
	file: File,
	signal: AbortSignal,
): Promise<void> => {
	const bytes = await extractAudioChunk(file, chunk);
	await browserApiClient.request({
		method: "POST",
		path: `${videoPath}/audio-chunks/${chunk.index}?startMs=${chunk.startMs}&durationMs=${chunk.durationMs}`,
		rawBody: new Blob([bytes.slice().buffer], { type: "audio/wav" }),
		signal,
	});
};
