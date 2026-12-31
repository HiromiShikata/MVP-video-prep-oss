import type { StatusTone } from "../../../components/ui/StatusBadge";

export type InvitationState = "valid" | "expired" | "cancelled" | "used";

/** One invitation as `GET /api/tenants/{tenantId}/invitations` lists it. */
export type InvitationListItem = {
	id: string;
	email: string;
	expiresAt: string;
	cancelledAt: string | null;
	usedAt: string | null;
	roleId: string;
	organizationIds: ReadonlyArray<string>;
	state: InvitationState;
};

export type InvitationStateBadge = {
	tone: StatusTone;
	label: string;
};

export const invitationStateBadge = (
	state: InvitationState,
): InvitationStateBadge => {
	switch (state) {
		case "valid":
			return { tone: "pending", label: "未使用" };
		case "expired":
			return { tone: "danger", label: "期限切れ" };
		case "cancelled":
			return { tone: "neutral", label: "取り消し済み" };
		case "used":
			return { tone: "success", label: "使用済み" };
	}
};

/** Only an invitation nobody has used and that is still open can be cancelled. */
export const canCancelInvitation = (invitation: InvitationListItem): boolean =>
	invitation.state === "valid";

export type InvitationDraft = {
	email: string;
	roleId: string;
	organizationIds: ReadonlyArray<string>;
};

export type InvitationDraftErrors = {
	email: string | null;
	roleId: string | null;
};

export const NO_INVITATION_DRAFT_ERRORS: InvitationDraftErrors = {
	email: null,
	roleId: null,
};

export const INVITATION_EMAIL_INVALID_MESSAGE =
	"メールアドレスの形式が正しくありません。";
export const INVITATION_ROLE_REQUIRED_MESSAGE = "ロールを選んでください。";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateInvitationDraft = (
	draft: InvitationDraft,
): InvitationDraftErrors => ({
	email: emailPattern.test(draft.email.trim())
		? null
		: INVITATION_EMAIL_INVALID_MESSAGE,
	roleId: draft.roleId === "" ? INVITATION_ROLE_REQUIRED_MESSAGE : null,
});

export const hasInvitationDraftErrors = (
	errors: InvitationDraftErrors,
): boolean => errors.email !== null || errors.roleId !== null;

/** Adds or removes one organization from the chosen list. */
export const toggleOrganizationId = (
	organizationIds: ReadonlyArray<string>,
	organizationId: string,
): ReadonlyArray<string> =>
	organizationIds.includes(organizationId)
		? organizationIds.filter((id) => id !== organizationId)
		: [...organizationIds, organizationId];
