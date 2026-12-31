import { describe, expect, it } from "vitest";
import { formatUtcDate } from "./date";

describe("formatUtcDate", () => {
	it.each([
		{ timestamp: "2026-12-31T23:30:00", expected: "2026-12-31 23:30" },
		{ timestamp: "2027-01-07T23:28:00", expected: "2027-01-07 23:28" },
		{ timestamp: "not a date", expected: "—" },
	])("formats $timestamp as $expected", ({ timestamp, expected }) => {
		expect(formatUtcDate(timestamp)).toBe(expected);
	});
});
