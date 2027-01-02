import { beforeEach, describe, expect, it, vi } from "vitest";
import { browserApiClient } from "../../../../api/browserApiClient";
import { ApiError } from "../../../../api/apiClient";
import { MEDIA_UPLOAD_MAX_TOTAL_BYTES } from "../../../../../../src/domain/entity/mediaUploadLimit";
import { captureFirstFrame } from "./captureFirstFrame";
import {
	registerStyleGuideReferenceVideo,
	startStyleGuideDraftRules,
} from "./registerStyleGuideReferenceVideo";

vi.mock("../../../../api/browserApiClient", () => ({
	browserApiClient: { request: vi.fn() },
}));
vi.mock("./captureFirstFrame", () => ({
	captureFirstFrame: vi.fn(
		async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
	),
}));
vi.mock(
	"../../../source-media-registration/adapter/repository/extractAudio",
	() => ({
		extractAudioChunk: vi.fn(async () => new Uint8Array([1, 2, 3])),
	}),
);

const request = vi.mocked(browserApiClient.request);
const base = "/api/tenants/t1/style-guides/g1/reference-videos";
const file = new File(["video"], "reference.mp4", { type: "video/mp4" });

beforeEach(() => {
	request.mockReset();
	request.mockImplementation(async (options) =>
		options.path === base
			? {
					id: "v1",
					styleGuideId: "g1",
					fileKey: "reference/v1",
					durationSeconds: 60,
					kind: "finished",
				}
			: {},
	);
});

describe("registerStyleGuideReferenceVideo", () => {
	it("sends the file, the audio and the frame at 0 seconds, in that order, and does not start the draft", async () => {
		await registerStyleGuideReferenceVideo(
			"t1",
			"g1",
			{ file, durationSeconds: 60 },
			new AbortController().signal,
		);
		const paths = request.mock.calls.map(
			([options]) => `${options.method} ${options.path}`,
		);
		expect(paths[0]).toBe(`POST ${base}`);
		expect(paths).toContain(`POST ${base}/v1/upload-parts/complete`);
		expect(paths.at(-1)).toBe(`POST ${base}/v1/frames?atSeconds=0`);
		expect(paths.some((path) => path.includes("audio-chunks/0"))).toBe(true);
		expect(paths.some((path) => path.includes("draft-rules"))).toBe(false);
		expect(vi.mocked(captureFirstFrame)).toHaveBeenCalledWith(file);
		const frameCall = request.mock.calls.at(-1)?.[0];
		if (frameCall === undefined) {
			throw new Error("No request was sent");
		}
		expect(frameCall.rawBody).toBeInstanceOf(Blob);
		expect((frameCall.rawBody as Blob).type).toBe("image/png");
	});
});

describe("registerStyleGuideReferenceVideo size limit", () => {
	it("refuses a file over 5 GiB before it registers anything", async () => {
		const large = new File(["video"], "large.mp4", { type: "video/mp4" });
		Object.defineProperty(large, "size", {
			value: MEDIA_UPLOAD_MAX_TOTAL_BYTES + 1,
		});
		const result = registerStyleGuideReferenceVideo(
			"t1",
			"g1",
			{ file: large, durationSeconds: 60 },
			new AbortController().signal,
		);
		await expect(result).rejects.toBeInstanceOf(ApiError);
		await expect(result).rejects.toMatchObject({
			status: 413,
			code: "total_too_large",
		});
		expect(request).not.toHaveBeenCalled();
	});
});

describe("startStyleGuideDraftRules", () => {
	it("starts the draft of the reference video and returns the drafted rules", async () => {
		request.mockResolvedValueOnce({
			items: [
				{
					id: "r1",
					styleGuideId: "g1",
					status: "draft",
					value: { itemCode: "duration", targetSeconds: 60 },
				},
			],
			total: 1,
		});
		const rules = await startStyleGuideDraftRules(
			"t1",
			"g1",
			"v1",
			new AbortController().signal,
		);
		expect(request).toHaveBeenCalledWith(
			expect.objectContaining({
				method: "POST",
				path: `${base}/v1/draft-rules`,
			}),
		);
		expect(rules).toHaveLength(1);
		expect(rules[0]?.status).toBe("draft");
	});
});
