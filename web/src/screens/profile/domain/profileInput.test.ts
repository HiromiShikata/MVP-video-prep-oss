import { describe, expect, it } from "vitest";
import {
	hasPasswordChangeErrors,
	validatePasswordChange,
	validateProfileName,
} from "./profileInput";

describe("validateProfileName", () => {
	it.each<{ name: string; expected: string | null }>([
		{ name: "Member", expected: null },
		{ name: "  ", expected: "名前を入力してください。" },
	])("'$name' -> $expected", ({ name, expected }) => {
		expect(validateProfileName(name)).toBe(expected);
	});
});

describe("validatePasswordChange", () => {
	it.each<{
		name: string;
		input: {
			currentPassword: string;
			newPassword: string;
			newPasswordConfirmation: string;
		};
		failed: ReadonlyArray<string>;
	}>([
		{
			name: "a valid change has no errors",
			input: {
				currentPassword: "old-value",
				newPassword: "new-value-1",
				newPasswordConfirmation: "new-value-1",
			},
			failed: [],
		},
		{
			name: "the current password is required",
			input: {
				currentPassword: "",
				newPassword: "new-value-1",
				newPasswordConfirmation: "new-value-1",
			},
			failed: ["currentPassword"],
		},
		{
			name: "the new password must meet the minimum length",
			input: {
				currentPassword: "old-value",
				newPassword: "short",
				newPasswordConfirmation: "short",
			},
			failed: ["newPassword"],
		},
		{
			name: "the confirmation must match",
			input: {
				currentPassword: "old-value",
				newPassword: "new-value-1",
				newPasswordConfirmation: "new-value-2",
			},
			failed: ["newPasswordConfirmation"],
		},
	])("$name", ({ input, failed }) => {
		const errors = validatePasswordChange(input);
		const failedFields = Object.entries(errors)
			.filter(([, message]) => message !== null)
			.map(([field]) => field);
		expect(failedFields).toEqual(failed);
		expect(hasPasswordChangeErrors(errors)).toBe(failed.length > 0);
	});
});
