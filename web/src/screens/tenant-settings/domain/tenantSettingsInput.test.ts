import { describe, expect, it } from "vitest";
import {
	hasTenantSettingsErrors,
	RETENTION_DAYS_INVALID_MESSAGE,
	TENANT_NAME_EMPTY_MESSAGE,
	tenantSettingsInputOf,
	validateTenantSettingsInput,
} from "./tenantSettingsInput";

describe("validateTenantSettingsInput", () => {
	it.each([
		{ retention: "30", expected: null },
		{ retention: "9999", expected: null },
		{ retention: "0", expected: RETENTION_DAYS_INVALID_MESSAGE },
		{ retention: "10000", expected: RETENTION_DAYS_INVALID_MESSAGE },
		{ retention: "3.5", expected: RETENTION_DAYS_INVALID_MESSAGE },
		{ retention: "", expected: RETENTION_DAYS_INVALID_MESSAGE },
	])(
		'a retention of "$retention" gives $expected',
		({ retention, expected }) => {
			const errors = validateTenantSettingsInput({
				name: "Example Tenant",
				sourceMediaRetentionDays: retention,
			});
			expect(errors.sourceMediaRetentionDays).toBe(expected);
			expect(errors.name).toBeNull();
		},
	);

	it("an empty name is reported", () => {
		const errors = validateTenantSettingsInput({
			name: "  ",
			sourceMediaRetentionDays: "30",
		});
		expect(errors.name).toBe(TENANT_NAME_EMPTY_MESSAGE);
		expect(hasTenantSettingsErrors(errors)).toBe(true);
	});
});

describe("tenantSettingsInputOf", () => {
	it("shows the saved retention as text", () => {
		expect(
			tenantSettingsInputOf({
				name: "Example Tenant",
				sourceMediaRetentionDays: 30,
			}),
		).toEqual({ name: "Example Tenant", sourceMediaRetentionDays: "30" });
	});
});
