export type TenantCreateInput = {
	name: string;
	ownerEmail: string;
};

export type TenantCreateErrors = {
	name: string | null;
	ownerEmail: string | null;
};

export const TENANT_NAME_REQUIRED_MESSAGE = "テナント名を入力してください。";
export const OWNER_EMAIL_INVALID_MESSAGE =
	"メールアドレスの形式が正しくありません。";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateTenantCreateInput = (
	input: TenantCreateInput,
): TenantCreateErrors => ({
	name: input.name.trim() === "" ? TENANT_NAME_REQUIRED_MESSAGE : null,
	ownerEmail: emailPattern.test(input.ownerEmail.trim())
		? null
		: OWNER_EMAIL_INVALID_MESSAGE,
});

export const hasTenantCreateErrors = (errors: TenantCreateErrors): boolean =>
	errors.name !== null || errors.ownerEmail !== null;

/** Formats an invitation expiry in Japan Standard Time for display. */
export const formatInvitationExpiry = (utcTimestamp: string): string => {
	const parts = new Intl.DateTimeFormat("ja-JP", {
		timeZone: "Asia/Tokyo",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(new Date(utcTimestamp));
	const value = (type: string) =>
		parts.find((part) => part.type === type)?.value ?? "";
	return `${value("year")}-${value("month")}-${value("day")} ${value("hour")}:${value("minute")}`;
};
