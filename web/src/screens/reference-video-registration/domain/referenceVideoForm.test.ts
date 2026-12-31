import { describe, expect, it } from "vitest";
import {
	hasReferenceVideoFormErrors,
	initialReferenceVideoForm,
	validateReferenceVideoForm,
	type ReferenceVideoForm,
} from "./referenceVideoForm";

const movie = new File(["x"], "reference.mp4", { type: "video/mp4" });

const validForm: ReferenceVideoForm = {
	file: movie,
	durationSeconds: 540,
	kind: "finished",
};

describe("validateReferenceVideoForm", () => {
	it.each([
		{ name: "a valid form", form: validForm, hasError: false },
		{ name: "no file", form: { ...validForm, file: null }, hasError: true },
		{
			name: "a text file",
			form: {
				...validForm,
				file: new File(["x"], "notes.txt", { type: "text/plain" }),
			},
			hasError: true,
		},
		{
			name: "a length not read from the file yet",
			form: { ...validForm, durationSeconds: null },
			hasError: true,
		},
		{
			name: "a zero length read from the file",
			form: { ...validForm, durationSeconds: 0 },
			hasError: true,
		},
		{
			name: "a length of one second",
			form: { ...validForm, durationSeconds: 1 },
			hasError: false,
		},
	])("reports an error for $name: $hasError", ({ form, hasError }) => {
		expect(hasReferenceVideoFormErrors(validateReferenceVideoForm(form))).toBe(
			hasError,
		);
	});

	it("names the file error when no file is chosen", () => {
		expect(validateReferenceVideoForm(initialReferenceVideoForm).file).toBe(
			"動画のファイルを選んでください。",
		);
	});

	it("names the length error when the length could not be read", () => {
		expect(
			validateReferenceVideoForm({ ...validForm, durationSeconds: null })
				.duration,
		).toBe(
			"動画の尺を読み取れませんでした。1 秒以上の動画を選び直してください。",
		);
	});
});
