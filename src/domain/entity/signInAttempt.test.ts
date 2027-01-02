import { describe, expect, it } from "vitest";
import {
	SIGN_IN_FAILURE_LIMIT,
	SIGN_IN_LOCK_MINUTES,
	SIGN_IN_WINDOW_MINUTES,
	reserveSignInAttempt,
	type SignInAttemptState,
} from "./signInAttempt";

const email = "owner@example.com";
const start = "2026-12-31T00:00:00.000Z";
const at = (minutes: number, seconds = 0): string =>
	new Date(Date.parse(start) + (minutes * 60 + seconds) * 1000).toISOString();

describe("sign-in attempt limit", () => {
	it("declares the limit, the window and the lock length", () => {
		expect(SIGN_IN_FAILURE_LIMIT).toBe(5);
		expect(SIGN_IN_WINDOW_MINUTES).toBe(15);
		expect(SIGN_IN_LOCK_MINUTES).toBe(15);
	});

	it.each([
		{
			name: "the first attempt starts a window",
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
			name: "the fifth attempt in the window is reserved and locks for 15 minutes",
			state: {
				email,
				failureCount: 4,
				windowStartedAt: at(0),
				lockedUntil: null,
			} satisfies SignInAttemptState,
			now: at(10),
			expected: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: at(25),
			},
		},
		{
			name: "an attempt after the window expired starts a new window",
			state: {
				email,
				failureCount: 4,
				windowStartedAt: at(0),
				lockedUntil: null,
			} satisfies SignInAttemptState,
			now: at(15, 1),
			expected: {
				email,
				failureCount: 1,
				windowStartedAt: at(15, 1),
				lockedUntil: null,
			},
		},
	])("reserves $name", ({ state, now, expected }) => {
		expect(reserveSignInAttempt(state, email, now)).toEqual(expected);
	});

	it.each([
		{
			name: "the lock is still running",
			state: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: at(15),
			} satisfies SignInAttemptState,
			now: at(14, 59),
		},
		{
			name: "the window is full without a lock",
			state: {
				email,
				failureCount: SIGN_IN_FAILURE_LIMIT,
				windowStartedAt: at(0),
				lockedUntil: null,
			} satisfies SignInAttemptState,
			now: at(1),
		},
	])("refuses an attempt when $name", ({ state, now }) => {
		expect(reserveSignInAttempt(state, email, now)).toBeNull();
	});

	it("allows an attempt again once the lock has ended", () => {
		const state = {
			email,
			failureCount: SIGN_IN_FAILURE_LIMIT,
			windowStartedAt: at(0),
			lockedUntil: at(15),
		} satisfies SignInAttemptState;
		expect(reserveSignInAttempt(state, email, at(15))).toEqual({
			email,
			failureCount: 1,
			windowStartedAt: at(15),
			lockedUntil: null,
		});
	});
});
