import { describe, expect, it } from "vitest";
import { ApiError } from "../../../api/apiClient";
import { loginFailureMessage } from "./loginFailure";

describe("loginFailureMessage", () => {
	it.each<{ name: string; error: unknown; expected: string }>([
		{
			name: "a wrong password says the credentials do not match",
			error: new ApiError(401, "invalid_credentials"),
			expected: "メールアドレスかパスワードが正しくありません。",
		},
		{
			name: "too many failed attempts say sign-in is paused for 15 minutes",
			error: new ApiError(429, "too_many_sign_in_attempts"),
			expected:
				"連続して失敗したため、15分間ログインできません。時間をおいて再度お試しください。",
		},
		{
			name: "no connection asks the user to retry later",
			error: new ApiError(0, "network_error"),
			expected: "通信できませんでした。時間をおいて再度お試しください。",
		},
		{
			name: "any other API error is a generic failure",
			error: new ApiError(500, "unknown_error"),
			expected: "ログインできませんでした。時間をおいて再度お試しください。",
		},
		{
			name: "a non-API error is a generic failure",
			error: new Error("boom"),
			expected: "ログインできませんでした。時間をおいて再度お試しください。",
		},
	])("$name", ({ error, expected }) => {
		expect(loginFailureMessage(error)).toBe(expected);
	});
});
