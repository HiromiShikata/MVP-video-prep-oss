import { describe, expect, it } from "vitest";
import { acceptedVideoContentTypeOf, isAcceptedVideoFile } from "./videoFile";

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

describe("acceptedVideoContentTypeOf", () => {
	it.each([
		{ name: "clip.mp4", type: "", expected: "video/mp4" },
		{ name: "CLIP.MOV", type: "", expected: "video/quicktime" },
		{ name: "clip", type: "video/quicktime", expected: "video/quicktime" },
		{ name: "clip.mp4", type: "video/mp4", expected: "video/mp4" },
		{ name: "clip.webm", type: "video/webm", expected: null },
	])("maps $name ($type) to $expected", ({ name, type, expected }) => {
		expect(acceptedVideoContentTypeOf({ name, type })).toBe(expected);
	});
});
