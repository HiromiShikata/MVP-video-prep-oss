import { describe, expect, it } from "vitest";
import {
	hasSourceMediaRegistrationErrors,
	validateSourceMediaRegistrationForm,
	type SourceMediaRegistrationForm,
} from "./sourceMediaRegistrationForm";

const recording = new File(["x"], "recording.mov", { type: "video/quicktime" });

const complete: SourceMediaRegistrationForm = {
	name: "Example recording",
	file: recording,
	rightsConfirmed: true,
};

describe("validateSourceMediaRegistrationForm", () => {
	it.each([
		{ name: "a complete form", form: complete, hasError: false },
		{ name: "a blank name", form: { ...complete, name: "  " }, hasError: true },
		{ name: "no file", form: { ...complete, file: null }, hasError: true },
		{
			name: "a non-video file",
			form: {
				...complete,
				file: new File(["x"], "notes.txt", { type: "text/plain" }),
			},
			hasError: true,
		},
		{
			name: "no rights consent",
			form: { ...complete, rightsConfirmed: false },
			hasError: true,
		},
	])("reports an error for $name: $hasError", ({ form, hasError }) => {
		expect(
			hasSourceMediaRegistrationErrors(
				validateSourceMediaRegistrationForm(form),
			),
		).toBe(hasError);
	});

	it("names the rights consent when it is missing, so the form cannot be sent without it", () => {
		const errors = validateSourceMediaRegistrationForm({
			...complete,
			rightsConfirmed: false,
		});
		expect(errors.rightsConfirmed).toBe(
			"素材の利用の許諾（出演者と権利者）を確認してください。",
		);
		expect(errors.name).toBeNull();
	});
});
