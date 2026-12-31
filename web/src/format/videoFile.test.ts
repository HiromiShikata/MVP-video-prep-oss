import { describe, expect, it } from "vitest";
import { isAcceptedVideoFile } from "./videoFile";

describe("isAcceptedVideoFile", () => {
	it.each([
		{ name: "clip.mp4", type: "", expected: true },
		{ name: "CLIP.MOV", type: "", expected: true },
		{ name: "clip", type: "video/quicktime", expected: true },
		{ name: "notes.txt", type: "text/plain", expected: false },
		{ name: "clip.avi", type: "video/x-msvideo", expected: false },
	])("accepts $name ($type): $expected", ({ name, type, expected }) => {
		expect(isAcceptedVideoFile({ name, type })).toBe(expected);
	});
});
