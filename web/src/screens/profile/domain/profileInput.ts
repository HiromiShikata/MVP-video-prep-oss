import { MIN_PASSWORD_LENGTH } from "../../invitation-accept/domain/invitationAccept";

export type PasswordChangeInput = {
	currentPassword: string;
	newPassword: string;
	newPasswordConfirmation: string;
};

export type PasswordChangeErrors = {
	currentPassword: string | null;
	newPassword: string | null;
	newPasswordConfirmation: string | null;
};

export const validateProfileName = (name: string): string | null =>
	name.trim() === "" ? "名前を入力してください。" : null;

export const validatePasswordChange = (
	input: PasswordChangeInput,
): PasswordChangeErrors => ({
	currentPassword:
		input.currentPassword === ""
			? "現在のパスワードを入力してください。"
			: null,
	newPassword:
		input.newPassword.length < MIN_PASSWORD_LENGTH
			? `新しいパスワードは ${MIN_PASSWORD_LENGTH} 文字以上にしてください。`
			: null,
	newPasswordConfirmation:
		input.newPasswordConfirmation === input.newPassword
			? null
			: "新しいパスワードが一致しません。",
});

export const hasPasswordChangeErrors = (
	errors: PasswordChangeErrors,
): boolean =>
	errors.currentPassword !== null ||
	errors.newPassword !== null ||
	errors.newPasswordConfirmation !== null;
