import { type DomainResult, fail, succeed } from "../result";

export type EmailAddressError = { reason: "email_invalid" };

const emailAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const normalizeEmailAddress = (
	input: string,
): DomainResult<string, EmailAddressError> => {
	const normalized = input.trim().toLowerCase();
	return emailAddressPattern.test(normalized)
		? succeed(normalized)
		: fail({ reason: "email_invalid" });
};
