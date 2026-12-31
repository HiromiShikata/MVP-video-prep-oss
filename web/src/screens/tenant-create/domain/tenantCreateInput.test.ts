import { describe, expect, it } from "vitest";
import {
	formatInvitationExpiry,
	hasTenantCreateErrors,
	OWNER_EMAIL_INVALID_MESSAGE,
	TENANT_NAME_REQUIRED_MESSAGE,
	RETENTION_DAYS_RANGE_MESSAGE,
	validateTenantCreateInput,
} from "./tenantCreateInput";

describe("validateTenantCreateInput", () => {
	it.each<{
		name: string;
		input: {
			name: string;
			ownerEmail: string;
			sourceMediaRetentionDays: string;
		};
		expected: {
			name: string | null;
			ownerEmail: string | null;
			sourceMediaRetentionDays: string | null;
		};
	}>([
		{
			name: "a complete input has no errors",
			input: {
				name: "Example Tenant",
				ownerEmail: "owner@example.com",
				sourceMediaRetentionDays: "90",
			},
			expected: {
				name: null,
				ownerEmail: null,
				sourceMediaRetentionDays: null,
			},
		},
		{
			name: "a blank name is required",
			input: {
				name: "   ",
				ownerEmail: "owner@example.com",
				sourceMediaRetentionDays: "90",
			},
			expected: {
				name: TENANT_NAME_REQUIRED_MESSAGE,
				ownerEmail: null,
				sourceMediaRetentionDays: null,
			},
		},
		{
			name: "an email without a domain is invalid",
			input: {
				name: "Example Tenant",
				ownerEmail: "owner@example",
				sourceMediaRetentionDays: "90",
			},
			expected: {
				name: null,
				ownerEmail: OWNER_EMAIL_INVALID_MESSAGE,
				sourceMediaRetentionDays: null,
			},
		},
		{
			name: "retention of 0 days is invalid",
			input: {
				name: "Example Tenant",
				ownerEmail: "owner@example.com",
				sourceMediaRetentionDays: "0",
			},
			expected: {
				name: null,
				ownerEmail: null,
				sourceMediaRetentionDays: RETENTION_DAYS_RANGE_MESSAGE,
			},
		},
		{
			name: "retention above 3650 days is invalid",
			input: {
				name: "Example Tenant",
				ownerEmail: "owner@example.com",
				sourceMediaRetentionDays: "3651",
			},
			expected: {
				name: null,
				ownerEmail: null,
				sourceMediaRetentionDays: RETENTION_DAYS_RANGE_MESSAGE,
			},
		},
		{
			name: "retention of 3650 days is valid",
			input: {
				name: "Example Tenant",
				ownerEmail: "owner@example.com",
				sourceMediaRetentionDays: "3650",
			},
			expected: {
				name: null,
				ownerEmail: null,
				sourceMediaRetentionDays: null,
			},
		},
		{
			name: "an email with a space is invalid",
			input: {
				name: "Example Tenant",
				ownerEmail: "own er@example.com",
				sourceMediaRetentionDays: "90",
			},
			expected: {
				name: null,
				ownerEmail: OWNER_EMAIL_INVALID_MESSAGE,
				sourceMediaRetentionDays: null,
			},
		},
	])("$name", ({ input, expected }) => {
		const errors = validateTenantCreateInput(input);
		expect(errors).toEqual(expected);
		expect(hasTenantCreateErrors(errors)).toBe(
			expected.name !== null ||
				expected.ownerEmail !== null ||
				expected.sourceMediaRetentionDays !== null,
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
