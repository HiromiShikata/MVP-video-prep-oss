import { describe, expect, it } from "vitest";
import {
	createStyleGuideReferenceVideo,
	type StyleGuideReferenceVideo,
} from "./styleGuideReferenceVideo";

const base: StyleGuideReferenceVideo = {
	id: "reference-video-1",
	styleGuideId: "style-guide-1",
	fileKey: "tenant-1/reference-video-1.mp4",
	durationSeconds: 60,
	kind: "finished",
};

describe("createStyleGuideReferenceVideo", () => {
	it.each([
		{ name: "known file name", fileName: "reference-example.mp4" },
		{ name: "unknown legacy file name", fileName: null },
	])("keeps the $name unchanged", ({ fileName }) => {
		const input = { ...base, fileName } as StyleGuideReferenceVideo;
		expect(createStyleGuideReferenceVideo(input)).toEqual({
			ok: true,
			value: input,
		});
	});

	it("accepts a finished video with a positive duration and rejects zero", () => {
		const cases = [
			{ name: "positive duration", input: base, expected: null },
			{
				name: "zero duration",
				input: { ...base, durationSeconds: 0 },
				expected: "duration_not_positive",
			},
		];
		const results = cases.map((c) => {
			const result = createStyleGuideReferenceVideo(c.input);
			return { name: c.name, reason: result.ok ? null : result.error.reason };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, reason: c.expected })),
		);
	});
});
