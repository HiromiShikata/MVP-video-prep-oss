import { describe, expect, it } from "vitest";
import {
	hasInvitationDraftErrors,
	INVITATION_EMAIL_INVALID_MESSAGE,
	INVITATION_ROLE_REQUIRED_MESSAGE,
	invitationStateBadge,
	validateInvitationDraft,
} from "./invitationListItem";

describe("invitationStateBadge", () => {
	it.each([
		{ state: "valid" as const, label: "未使用" },
		{ state: "expired" as const, label: "期限切れ" },
		{ state: "cancelled" as const, label: "取り消し済み" },
		{ state: "used" as const, label: "使用済み" },
	])("$state is shown as $label", ({ state, label }) => {
		expect(invitationStateBadge(state).label).toBe(label);
	});
});

describe("validateInvitationDraft", () => {
	it.each([
		{
			name: "a complete draft has no errors",
			draft: { email: "a@example.com", roleId: "r1", organizationIds: [] },
			email: null,
			roleId: null,
		},
		{
			name: "a malformed email is rejected",
			draft: { email: "a@", roleId: "r1", organizationIds: [] },
			email: INVITATION_EMAIL_INVALID_MESSAGE,
			roleId: null,
		},
		{
			name: "a missing role is rejected",
			draft: { email: "a@example.com", roleId: "", organizationIds: [] },
			email: null,
			roleId: INVITATION_ROLE_REQUIRED_MESSAGE,
		},
	])("$name", ({ draft, email, roleId }) => {
		const errors = validateInvitationDraft(draft);
		expect(errors).toEqual({ email, roleId });
		expect(hasInvitationDraftErrors(errors)).toBe(
			email !== null || roleId !== null,
		);
	});
});
