import { describe, expect, it } from "vitest";
import {
	formatInvitationExpiry,
	hasTenantCreateErrors,
	OWNER_EMAIL_INVALID_MESSAGE,
	TENANT_NAME_REQUIRED_MESSAGE,
	validateTenantCreateInput,
} from "./tenantCreateInput";

describe("validateTenantCreateInput", () => {
	it.each<{
		name: string;
		input: { name: string; ownerEmail: string };
		expected: { name: string | null; ownerEmail: string | null };
	}>([
		{
			name: "a complete input has no errors",
			input: { name: "Example Tenant", ownerEmail: "owner@example.com" },
			expected: { name: null, ownerEmail: null },
		},
		{
			name: "a blank name is required",
			input: { name: "   ", ownerEmail: "owner@example.com" },
			expected: { name: TENANT_NAME_REQUIRED_MESSAGE, ownerEmail: null },
		},
		{
			name: "an email without a domain is invalid",
			input: { name: "Example Tenant", ownerEmail: "owner@example" },
			expected: { name: null, ownerEmail: OWNER_EMAIL_INVALID_MESSAGE },
		},
		{
			name: "an email with a space is invalid",
			input: { name: "Example Tenant", ownerEmail: "own er@example.com" },
			expected: { name: null, ownerEmail: OWNER_EMAIL_INVALID_MESSAGE },
		},
	])("$name", ({ input, expected }) => {
		const errors = validateTenantCreateInput(input);
		expect(errors).toEqual(expected);
		expect(hasTenantCreateErrors(errors)).toBe(
			expected.name !== null || expected.ownerEmail !== null,
		);
	});
});

describe("formatInvitationExpiry", () => {
	it.each<{ name: string; utc: string; expected: string }>([
		{
			name: "UTC midnight is 09:00 in Japan",
			utc: "2027-01-10T00:00:00Z",
			expected: "2027-01-10 09:00",
		},
		{
			name: "late UTC rolls over to the next Japan day",
			utc: "2027-01-10T16:30:00Z",
			expected: "2027-01-11 01:30",
		},
	])("$name", ({ utc, expected }) => {
		expect(formatInvitationExpiry(utc)).toBe(expected);
	});
});
