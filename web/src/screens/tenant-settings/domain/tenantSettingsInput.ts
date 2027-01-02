export type TenantSettingsInput = {
	name: string;
	sourceMediaRetentionDays: string;
};

export type TenantSettingsErrors = {
	name: string | null;
	sourceMediaRetentionDays: string | null;
};

export const NO_TENANT_SETTINGS_ERRORS: TenantSettingsErrors = {
	name: null,
	sourceMediaRetentionDays: null,
};

export const TENANT_NAME_EMPTY_MESSAGE = "テナント名を入力してください。";
export const RETENTION_DAYS_INVALID_MESSAGE =
	"保存期間は 1 から 9999 までの整数で入力してください。";

const retentionDaysPattern = /^[1-9]\d{0,3}$/;

export const validateTenantSettingsInput = (
	input: TenantSettingsInput,
): TenantSettingsErrors => ({
	name: input.name.trim() === "" ? TENANT_NAME_EMPTY_MESSAGE : null,
	sourceMediaRetentionDays: retentionDaysPattern.test(
		input.sourceMediaRetentionDays.trim(),
	)
		? null
		: RETENTION_DAYS_INVALID_MESSAGE,
});

export const hasTenantSettingsErrors = (
	errors: TenantSettingsErrors,
): boolean => errors.name !== null || errors.sourceMediaRetentionDays !== null;

export const tenantSettingsInputOf = (tenant: {
	name: string;
	sourceMediaRetentionDays: number;
}): TenantSettingsInput => ({
	name: tenant.name,
	sourceMediaRetentionDays: String(tenant.sourceMediaRetentionDays),
});

export const LEARNING_USE_LABEL = "無効";
