import { describe, expect, it } from "vitest";
import {
	canCancelInvitation,
	hasInvitationDraftErrors,
	INVITATION_EMAIL_INVALID_MESSAGE,
	INVITATION_ROLE_REQUIRED_MESSAGE,
	invitationStateBadge,
	toggleOrganizationId,
	validateInvitationDraft,
	type InvitationListItem,
	type InvitationState,
} from "./invitationListItem";

const invitation: InvitationListItem = {
	id: "i1",
	email: "invitee@example.com",
	expiresAt: "2027-01-10T00:00:00.000Z",
	cancelledAt: null,
	usedAt: null,
	roleId: "r1",
	organizationIds: [],
	state: "valid",
};

describe("invitationStateBadge", () => {
	it.each<{ state: InvitationState; tone: string; label: string }>([
		{ state: "valid", tone: "pending", label: "未使用" },
		{ state: "expired", tone: "danger", label: "期限切れ" },
		{ state: "cancelled", tone: "neutral", label: "取り消し済み" },
		{ state: "used", tone: "success", label: "使用済み" },
	])("$state shows $label as $tone", ({ state, tone, label }) => {
		expect(invitationStateBadge(state)).toEqual({ tone, label });
	});
});

describe("canCancelInvitation", () => {
	it.each<{ state: InvitationState; expected: boolean }>([
		{ state: "valid", expected: true },
		{ state: "expired", expected: false },
		{ state: "cancelled", expected: false },
		{ state: "used", expected: false },
	])(
		"a $state invitation can be cancelled: $expected",
		({ state, expected }) => {
			expect(canCancelInvitation({ ...invitation, state })).toBe(expected);
		},
	);
});

describe("validateInvitationDraft", () => {
	it.each([
		{
			name: "a complete draft has no errors",
			draft: {
				email: "invitee@example.com",
				roleId: "r1",
				organizationIds: [],
			},
			email: null,
			roleId: null,
		},
		{
			name: "a malformed email and no role are both reported",
			draft: { email: "invitee@example", roleId: "", organizationIds: [] },
			email: INVITATION_EMAIL_INVALID_MESSAGE,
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

describe("toggleOrganizationId", () => {
	it.each([
		{ current: [], id: "o1", expected: ["o1"] },
		{ current: ["o1"], id: "o1", expected: [] },
		{ current: ["o1"], id: "o2", expected: ["o1", "o2"] },
	])("$current with $id becomes $expected", ({ current, id, expected }) => {
		expect(toggleOrganizationId(current, id)).toEqual(expected);
	});
});
