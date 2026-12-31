import { describe, expect, it } from "vitest";
import { addSecondsToTimestamp, isUtcTimestamp } from "./timestamp";

describe("isUtcTimestamp", () => {
	it("accepts UTC ISO 8601 values ending with Z and rejects others", () => {
		const cases = [
			{ value: "2026-01-01T00:00:00Z", expected: true },
			{ value: "2026-01-01T00:00:00.123Z", expected: true },
			{ value: "2026-01-01T09:00:00+09:00", expected: false },
			{ value: "2026-01-01", expected: false },
			{ value: "2026-13-01T00:00:00Z", expected: false },
		];
		expect(cases.map((c) => ({ value: c.value, valid: isUtcTimestamp(c.value) }))).toEqual(
			cases.map((c) => ({ value: c.value, valid: c.expected })),
		);
	});
});

describe("addSecondsToTimestamp", () => {
	it("adds seconds in UTC", () => {
		const cases = [
			{ value: "2026-01-01T00:00:00Z", seconds: 86400, expected: "2026-01-02T00:00:00.000Z" },
			{ value: "2026-12-31T23:59:30Z", seconds: 60, expected: "2027-01-01T00:00:30.000Z" },
		];
		expect(cases.map((c) => addSecondsToTimestamp(c.value, c.seconds))).toEqual(cases.map((c) => c.expected));
	});
});
