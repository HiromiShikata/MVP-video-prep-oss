import { type DomainResult, fail, succeed } from "../result";

export const userPasswordMinimumLength = 8;
export const userPasswordMaximumLength = 256;

export type UserPasswordPolicyError =
	{ reason: "password_too_short" } | { reason: "password_too_long" };

export const judgeUserPassword = (
	password: string,
): DomainResult<string, UserPasswordPolicyError> => {
	if (password.length < userPasswordMinimumLength) {
		return fail({ reason: "password_too_short" });
	}
	if (password.length > userPasswordMaximumLength) {
		return fail({ reason: "password_too_long" });
	}
	return succeed(password);
};
