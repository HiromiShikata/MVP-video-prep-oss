import { describe, expect, it } from "vitest";
import {
	SIGN_IN_FAILURE_LIMIT,
	SIGN_IN_LOCK_MINUTES,
	SIGN_IN_WINDOW_MINUTES,
	recordSignInFailure,
	signInGate,
	type SignInAttemptState,
} from "./signInAttempt";

const email = "owner@example.com";
const start = "2026-12-31T00:00:00.000Z";
const at = (minutes: number, seconds = 0): string =>
	new Date(
		Date.parse(start) + (minutes * 60 + seconds) * 1000,
	).toISOString();

describe("sign-in attempt limit", () => {
	it("declares the limit, the window and the lock length", () => {
		expect(SIGN_IN_FAILURE_LIMIT).toBe(5);
		expect(SIGN_IN_WINDOW_MINUTES).toBe(15);
		expect(SIGN_IN_LOCK_MINUTES).toBe(15);
	});

	it.each([
		{
			name: "no record",
			state: null,
			now: at(0),
			expected: { kind: "open" },
		},
		{
			name: "four failures inside the window",
			state: {
				email,
				failureCount: 4,
				windowStartedAt: at(0),
				lockedUntil: null,
			} satisfies SignInAttemptState,
			now: at(14, 59),
			expected: { kind: "open" },
		},
		{
			name: "lock still running",
			state: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: at(15),
			} satisfies SignInAttemptState,
			now: at(14, 59),
			expected: { kind: "locked", lockedUntil: at(15) },
		},
		{
			name: "lock ended exactly at its time",
			state: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: at(15),
			} satisfies SignInAttemptState,
			now: at(15),
			expected: { kind: "open" },
		},
	])("gates the sign-in when $name", ({ state, now, expected }) => {
		expect(signInGate(state, now)).toEqual(expected);
	});

	it.each([
		{
			name: "first failure starts a window",
			state: null,
			now: at(0),
			expected: {
				email,
				failureCount: 1,
				windowStartedAt: at(0),
				lockedUntil: null,
			},
		},
		{
			name: "fifth failure in the window locks for 15 minutes",
			state: {
				email,
				failureCount: 4,
				windowStartedAt: at(0),
				lockedUntil: null,
			},
			now: at(10),
			expected: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: at(25),
			},
		},
		{
			name: "a failure after the window expired starts a new window",
			state: {
				email,
				failureCount: 4,
				windowStartedAt: at(0),
				lockedUntil: null,
			},
			now: at(15, 1),
			expected: {
				email,
				failureCount: 1,
				windowStartedAt: at(15, 1),
				lockedUntil: null,
			},
		},
	])("records a failure: $name", ({ state, now, expected }) => {
		expect(recordSignInFailure(state, email, now ?? at(0))).toEqual(expected);
	});
});
