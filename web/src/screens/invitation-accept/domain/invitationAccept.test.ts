import { describe, expect, it } from "vitest";
import { ApiError } from "../../../api/apiClient";
import {
	hasInvitationAcceptErrors,
	invitationAcceptFailureMessage,
	invitationUnusableMessage,
	validateInvitationAccept,
} from "./invitationAccept";

describe("validateInvitationAccept", () => {
	it.each<{
		name: string;
		input: { name: string; password: string; passwordConfirmation: string };
		expectedFields: ReadonlyArray<string>;
	}>([
		{
			name: "a valid input has no errors",
			input: {
				name: "Member",
				password: "long-enough",
				passwordConfirmation: "long-enough",
			},
			expectedFields: [],
		},
		{
			name: "a blank name is required",
			input: {
				name: " ",
				password: "long-enough",
				passwordConfirmation: "long-enough",
			},
			expectedFields: ["name"],
		},
		{
			name: "a password shorter than the minimum is rejected",
			input: {
				name: "Member",
				password: "short",
				passwordConfirmation: "short",
			},
			expectedFields: ["password"],
		},
		{
			name: "a mismatched confirmation is rejected",
			input: {
				name: "Member",
				password: "long-enough",
				passwordConfirmation: "other-value",
			},
			expectedFields: ["passwordConfirmation"],
		},
	])("$name", ({ input, expectedFields }) => {
		const errors = validateInvitationAccept(input);
		const failed = Object.entries(errors)
			.filter(([, message]) => message !== null)
			.map(([field]) => field);
		expect(failed).toEqual(expectedFields);
		expect(hasInvitationAcceptErrors(errors)).toBe(expectedFields.length > 0);
	});
});

describe("invitationUnusableMessage", () => {
	it.each<{ name: string; error: unknown; contains: string }>([
		{
			name: "expired link asks for a new link",
			error: new ApiError(410, "invitation_expired"),
			contains: "期限が切れています",
		},
		{
			name: "cancelled link says it was cancelled",
			error: new ApiError(410, "invitation_cancelled"),
			contains: "取り消されています",
		},
		{
			name: "used link says it was used",
			error: new ApiError(410, "invitation_used"),
			contains: "使用済みです",
		},
		{
			name: "unknown link is not correct",
			error: new ApiError(404, "invitation_not_found"),
			contains: "正しくありません",
		},
		{
			name: "no connection asks to retry",
			error: new ApiError(0, "network_error"),
			contains: "通信できませんでした",
		},
	])("$name", ({ error, contains }) => {
		expect(invitationUnusableMessage(error)).toContain(contains);
	});
});

describe("invitationAcceptFailureMessage", () => {
	const genericMessage =
		"登録できませんでした。入力内容を確認して再度お試しください。";
	it.each<{ name: string; error: unknown; expected: string }>([
		{
			name: "expired at submit shows the same reason as the lookup",
			error: new ApiError(409, "invitation_expired"),
			expected: invitationUnusableMessage(
				new ApiError(410, "invitation_expired"),
			),
		},
		{
			name: "cancelled at submit shows the same reason as the lookup",
			error: new ApiError(409, "invitation_cancelled"),
			expected: invitationUnusableMessage(
				new ApiError(410, "invitation_cancelled"),
			),
		},
		{
			name: "used at submit shows the same reason as the lookup",
			error: new ApiError(409, "invitation_used"),
			expected: invitationUnusableMessage(new ApiError(410, "invitation_used")),
		},
		{
			name: "an unrelated code keeps the generic message",
			error: new ApiError(400, "validation_failed"),
			expected: genericMessage,
		},
		{
			name: "no connection keeps the communication message",
			error: new ApiError(0, "network_error"),
			expected: "通信できませんでした。時間をおいて再度お試しください。",
		},
	])("$name", ({ error, expected }) => {
		expect(invitationAcceptFailureMessage(error)).toBe(expected);
	});
});
