import { describe, expect, it } from "vitest";
import {
	calculateRetentionExpiry,
	isRetentionExpired,
	registerSourceMedia,
	type SourceMediaRegistrationInput,
} from "./sourceMedia";

const base: SourceMediaRegistrationInput = {
	id: "source-media-1",
	tenantId: "tenant-1",
	name: "Recording 1",
	fileKey: "tenant-1/source-media-1.mp4",
	durationSeconds: 3600,
	rightsConfirmed: true,
	rightsConfirmedAt: "2026-01-01T00:00:00Z",
	registeredByTenantUserId: "tenant-user-1",
	registeredAt: "2026-01-01T00:00:00Z",
	sourceMediaRetentionDays: 30,
};

const cases: readonly {
	name: string;
	input: SourceMediaRegistrationInput;
	expectedReason: string | null;
}[] = [
	{
		name: "rights confirmed with date and registrant",
		input: base,
		expectedReason: null,
	},
	{
		name: "rights not confirmed",
		input: { ...base, rightsConfirmed: false },
		expectedReason: "rights_not_confirmed",
	},
	{
		name: "rights confirmed without a date",
		input: { ...base, rightsConfirmedAt: null },
		expectedReason: "rights_confirmed_at_missing",
	},
	{
		name: "no registrant",
		input: { ...base, registeredByTenantUserId: null },
		expectedReason: "registrant_missing",
	},
	{
		name: "blank name",
		input: { ...base, name: " " },
		expectedReason: "name_empty",
	},
	{
		name: "zero duration",
		input: { ...base, durationSeconds: 0 },
		expectedReason: "duration_not_positive",
	},
	{
		name: "zero retention days",
		input: { ...base, sourceMediaRetentionDays: 0 },
		expectedReason: "retention_days_out_of_range",
	},
	{
		name: "negative retention days",
		input: { ...base, sourceMediaRetentionDays: -1 },
		expectedReason: "retention_days_out_of_range",
	},
	{
		name: "NaN retention days",
		input: { ...base, sourceMediaRetentionDays: Number.NaN },
		expectedReason: "retention_days_out_of_range",
	},
	{
		name: "retention days beyond the maximum",
		input: { ...base, sourceMediaRetentionDays: 1000000000 },
		expectedReason: "retention_days_out_of_range",
	},
];

describe("registerSourceMedia", () => {
	it("registers only with rights confirmed, a date and a registrant", () => {
		const results = cases.map((c) => {
			const result = registerSourceMedia(c.input);
			return {
				name: c.name,
				reason: result.ok ? null : result.error.reason,
				state: result.ok ? result.value.processingState.kind : null,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({
				name: c.name,
				reason: c.expectedReason,
				state: c.expectedReason === null ? "waiting" : null,
			})),
		);
	});

	it("keeps the confirmation date and registrant and computes the retention expiry", () => {
		const result = registerSourceMedia(base);
		expect(
			result.ok && {
				rightsConfirmedAt: result.value.rightsConfirmedAt,
				registeredByTenantUserId: result.value.registeredByTenantUserId,
				retentionExpiresAt: result.value.retentionExpiresAt,
			},
		).toEqual({
			rightsConfirmedAt: "2026-01-01T00:00:00Z",
			registeredByTenantUserId: "tenant-user-1",
			retentionExpiresAt: "2026-01-31T00:00:00.000Z",
		});
	});
});

describe("retention", () => {
	it("calculates the expiry in UTC and reports expiry at and after that instant", () => {
		const cases = [
			{
				registeredAt: "2026-01-01T00:00:00Z",
				days: 1,
				now: "2026-01-01T23:59:59Z",
				expiresAt: "2026-01-02T00:00:00.000Z",
				expired: false,
			},
			{
				registeredAt: "2026-01-01T00:00:00Z",
				days: 1,
				now: "2026-01-02T00:00:00Z",
				expiresAt: "2026-01-02T00:00:00.000Z",
				expired: true,
			},
			{
				registeredAt: "2026-12-31T12:00:00Z",
				days: 30,
				now: "2027-01-01T00:00:00Z",
				expiresAt: "2027-01-30T12:00:00.000Z",
				expired: false,
			},
		];
		const results = cases.map((c) => {
			const expiresAt = calculateRetentionExpiry(c.registeredAt, c.days);
			if (!expiresAt.ok) {
				return { expiresAt: null, expired: null };
			}
			const expired = isRetentionExpired(expiresAt.value, c.now);
			return {
				expiresAt: expiresAt.value,
				expired: expired.ok ? expired.value : null,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({ expiresAt: c.expiresAt, expired: c.expired })),
		);
	});

	it("rejects an offset-less or invalid timestamp instead of reading it as local time", () => {
		const cases = [
			{ registeredAt: "2026-01-01T00:00:00", expected: "not_utc_timestamp" },
			{
				registeredAt: "2026-01-01T09:00:00+09:00",
				expected: "not_utc_timestamp",
			},
			{ registeredAt: "2026-02-30T00:00:00Z", expected: "not_utc_timestamp" },
			{ registeredAt: "not a date", expected: "not_utc_timestamp" },
		];
		const results = cases.map((c) => {
			const result = calculateRetentionExpiry(c.registeredAt, 1);
			return {
				registeredAt: c.registeredAt,
				reason: result.ok ? null : result.error.reason,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({ registeredAt: c.registeredAt, reason: c.expected })),
		);
	});
});
