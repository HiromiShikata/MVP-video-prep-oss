import { describe, expect, it } from "vitest";
import { formatUtcDate } from "./date";

describe("formatUtcDate", () => {
	it.each([
		{ timestamp: "2026-12-31T23:30:00Z", expected: "2026-12-31" },
		{ timestamp: "2027-01-01T00:00:00.000Z", expected: "2027-01-01" },
		{ timestamp: "not a date", expected: "—" },
	])("formats $timestamp as $expected", ({ timestamp, expected }) => {
		expect(formatUtcDate(timestamp)).toBe(expected);
	});
});
