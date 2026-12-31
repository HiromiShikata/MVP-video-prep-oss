import type { InvitationRecord } from "../../../api/tenantRecords";
import type { StatusTone } from "../../../components/ui/StatusBadge";

/** One invitation as `GET /api/tenants/{tenantId}/invitations` lists it. */
export type InvitationListItem = InvitationRecord;

export type InvitationStateBadge = {
	tone: StatusTone;
	label: string;
};

export const invitationStateBadge = (
	state: InvitationRecord["state"],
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
