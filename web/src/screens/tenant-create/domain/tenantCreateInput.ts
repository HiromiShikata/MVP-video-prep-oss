export type TenantCreateInput = {
	name: string;
	ownerEmail: string;
	/** Kept as text until it is checked; sent as a whole number. */
	sourceMediaRetentionDays: string;
};

export type TenantCreateErrors = {
	name: string | null;
	ownerEmail: string | null;
	sourceMediaRetentionDays: string | null;
};

/** The retention period the screen starts with, in days. */
export const DEFAULT_SOURCE_MEDIA_RETENTION_DAYS = "90";

export const TENANT_NAME_REQUIRED_MESSAGE = "テナント名を入力してください。";
export const OWNER_EMAIL_INVALID_MESSAGE =
	"メールアドレスの形式が正しくありません。";

export const RETENTION_DAYS_RANGE_MESSAGE =
	"素材の保存期間（日）は1から3650までの整数で入力してください。";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const retentionDaysPattern = /^[1-9]\d{0,3}$/;

export const validateTenantCreateInput = (
	input: TenantCreateInput,
): TenantCreateErrors => ({
	name: input.name.trim() === "" ? TENANT_NAME_REQUIRED_MESSAGE : null,
	ownerEmail: emailPattern.test(input.ownerEmail.trim())
		? null
		: OWNER_EMAIL_INVALID_MESSAGE,
	sourceMediaRetentionDays:
		retentionDaysPattern.test(input.sourceMediaRetentionDays.trim()) &&
		Number(input.sourceMediaRetentionDays.trim()) <= 3650
			? null
			: RETENTION_DAYS_RANGE_MESSAGE,
});

export const hasTenantCreateErrors = (errors: TenantCreateErrors): boolean =>
	errors.name !== null ||
	errors.ownerEmail !== null ||
	errors.sourceMediaRetentionDays !== null;
