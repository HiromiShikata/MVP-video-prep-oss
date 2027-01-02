import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatLocalDateTime } from "./date";

describe("formatLocalDateTime without explicit timezone", () => {
	it.each([
		{ timestamp: "2026-12-31T23:30:00", expected: "2026-12-31 23:30" },
		{ timestamp: "2027-01-07T23:28:00", expected: "2027-01-07 23:28" },
		{ timestamp: "not a date", expected: "—" },
	])("formats $timestamp as $expected", ({ timestamp, expected }) => {
		expect(formatLocalDateTime(timestamp)).toBe(expected);
	});
});

describe("formatLocalDateTime in viewer timezone", () => {
	const originalTimeZone = process.env.TZ;

	beforeEach(() => {
		process.env.TZ = "Asia/Tokyo";
	});

	afterEach(() => {
		process.env.TZ = originalTimeZone;
	});

	it.each([
		{
			name: "shows the viewer's time zone, not UTC",
			timestamp: "2027-01-07T14:28:00Z",
			timeZone: "Asia/Tokyo",
			expected: "2027-01-07 23:28",
		},
		{
			name: "moves the date when the local day differs from the UTC day",
			timestamp: "2026-12-31T20:00:00Z",
			timeZone: "Asia/Tokyo",
			expected: "2027-01-01 05:00",
		},
		{
			name: "follows another viewer's time zone",
			timestamp: "2027-01-07T14:28:00Z",
			timeZone: "America/New_York",
			expected: "2027-01-07 09:28",
		},
		{
			name: "an invalid timestamp shows a dash",
			timestamp: "not a date",
			timeZone: "Asia/Tokyo",
			expected: "—",
		},
	])("$name", ({ timestamp, timeZone, expected }) => {
		process.env.TZ = timeZone;
		expect(formatLocalDateTime(timestamp)).toBe(expected);
	});
});
