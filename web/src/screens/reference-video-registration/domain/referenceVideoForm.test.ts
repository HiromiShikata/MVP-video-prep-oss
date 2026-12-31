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
	durationText: "00:09:00",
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
			name: "a blank duration",
			form: { ...validForm, durationText: "" },
			hasError: true,
		},
		{
			name: "a zero duration",
			form: { ...validForm, durationText: "00:00:00" },
			hasError: true,
		},
		{
			name: "a duration without the colon form",
			form: { ...validForm, durationText: "540" },
			hasError: true,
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
});
