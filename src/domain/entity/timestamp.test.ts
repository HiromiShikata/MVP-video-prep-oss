import { describe, expect, it } from "vitest";
import {
	addSecondsToTimestamp,
	isUtcTimestamp,
	parseUtcTimestamp,
} from "./timestamp";

describe("isUtcTimestamp", () => {
	it("accepts UTC ISO 8601 values ending with Z and rejects others", () => {
		const cases = [
			{ value: "2026-01-01T00:00:00Z", expected: true },
			{ value: "2026-01-01T00:00:00.123Z", expected: true },
			{ value: "2026-01-01T09:00:00+09:00", expected: false },
			{ value: "2026-01-01", expected: false },
			{ value: "2026-13-01T00:00:00Z", expected: false },
			{ value: "2026-02-30T00:00:00Z", expected: false },
			{ value: "2026-01-01T24:00:00Z", expected: false },
			{ value: "2026-01-01T00:00:00", expected: false },
			{ value: "2026-01-01T00:00:00.1Z", expected: true },
		];
		expect(
			cases.map((c) => ({ value: c.value, valid: isUtcTimestamp(c.value) })),
		).toEqual(cases.map((c) => ({ value: c.value, valid: c.expected })));
	});
});

describe("addSecondsToTimestamp", () => {
	it("adds seconds in UTC", () => {
		const cases = [
			{
				value: "2026-01-01T00:00:00Z",
				seconds: 86400,
				expected: "2026-01-02T00:00:00.000Z",
			},
			{
				value: "2026-12-31T23:59:30Z",
				seconds: 60,
				expected: "2027-01-01T00:00:30.000Z",
			},
		];
		expect(
			cases.map((c) => {
				const result = addSecondsToTimestamp(c.value, c.seconds);
				return result.ok ? result.value : null;
			}),
		).toEqual(cases.map((c) => c.expected));
	});
});

describe("parseUtcTimestamp", () => {
	it("returns the epoch milliseconds of a UTC timestamp and rejects a value without the Z designator", () => {
		const cases = [
			{ value: "1970-01-01T00:00:01Z", expected: 1000 },
			{ value: "1970-01-01T00:00:01", expected: null },
		];
		expect(
			cases.map((c) => {
				const result = parseUtcTimestamp(c.value);
				return { value: c.value, epoch: result.ok ? result.value : null };
			}),
		).toEqual(cases.map((c) => ({ value: c.value, epoch: c.expected })));
	});
});
