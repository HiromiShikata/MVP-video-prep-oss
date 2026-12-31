import { ApiError } from "../../../api/apiClient";

export const MIN_PASSWORD_LENGTH = 8;

/** The tenant and the invited address that a valid invitation token reveals. */
export type InvitationLookup = {
	tenant: { name: string };
	email: string;
};

export type InvitationAcceptInput = {
	name: string;
	password: string;
	passwordConfirmation: string;
};

export type InvitationAcceptErrors = {
	name: string | null;
	password: string | null;
	passwordConfirmation: string | null;
};

export const validateInvitationAccept = (
	input: InvitationAcceptInput,
): InvitationAcceptErrors => ({
	name: input.name.trim() === "" ? "名前を入力してください。" : null,
	password:
		input.password.length < MIN_PASSWORD_LENGTH
			? `パスワードは ${MIN_PASSWORD_LENGTH} 文字以上にしてください。`
			: null,
	passwordConfirmation:
		input.passwordConfirmation === input.password
			? null
			: "パスワードが一致しません。",
});

export const hasInvitationAcceptErrors = (
	errors: InvitationAcceptErrors,
): boolean =>
	errors.name !== null ||
	errors.password !== null ||
	errors.passwordConfirmation !== null;

/** Why an invitation link cannot be used, shown to the person who opened it. */
export const invitationUnusableMessage = (error: unknown): string => {
	if (error instanceof ApiError) {
		if (error.status === 0) {
			return "通信できませんでした。時間をおいて再度お試しください。";
		}
		switch (error.code) {
			case "invitation_expired":
				return "この招待リンクは期限が切れています。Owner に新しい招待リンクを依頼してください。";
			case "invitation_cancelled":
				return "この招待リンクは取り消されています。Owner に確認してください。";
			case "invitation_used":
				return "この招待リンクは使用済みです。ログインしてください。";
		}
	}
	return "この招待リンクは正しくありません。Owner から届いたリンクを開いてください。";
};
