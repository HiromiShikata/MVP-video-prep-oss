import { describe, expect, it } from "vitest";
import {
	transcriptionDailyLimitSeconds,
	transcriptionSecondsOf,
	transcriptionUsageDay,
} from "./transcriptionDailyLimit";

describe("transcription daily limit", () => {
	it.each([
		{ name: "unset env uses 180 minutes", value: undefined, expected: 10_800 },
		{ name: "empty env uses 180 minutes", value: "", expected: 10_800 },
		{ name: "env sets minutes", value: "60", expected: 3_600 },
	])("$name", ({ value, expected }) => {
		expect(transcriptionDailyLimitSeconds(value)).toBe(expected);
	});

	it.each(["0", "-1", "abc", "1.5"])(
		"refuses an env value of %s instead of guessing a limit",
		(value) => {
			expect(() => transcriptionDailyLimitSeconds(value)).toThrow();
		},
	);

	it.each([
		{ at: "2026-12-31T23:59:59.999Z", day: "2026-12-31" },
		{ at: "2027-01-01T00:00:00.000Z", day: "2027-01-01" },
	])("counts the UTC day of $at as $day", ({ at, day }) => {
		expect(transcriptionUsageDay(at)).toBe(day);
	});

	it.each([
		{ durationMs: 1, seconds: 1 },
		{ durationMs: 1_000, seconds: 1 },
		{ durationMs: 60_001, seconds: 61 },
	])(
		"rounds $durationMs ms up to $seconds seconds",
		({ durationMs, seconds }) => {
			expect(transcriptionSecondsOf(durationMs)).toBe(seconds);
		},
	);
});
