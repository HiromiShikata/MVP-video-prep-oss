import type { Timestamp } from "./timestamp";

export const SIGN_IN_FAILURE_LIMIT = 5;
export const SIGN_IN_WINDOW_MINUTES = 15;
export const SIGN_IN_LOCK_MINUTES = 15;

export type SignInAttemptState = {
	email: string;
	failureCount: number;
	windowStartedAt: Timestamp;
	lockedUntil: Timestamp | null;
};

export type SignInGate =
	{ kind: "open" } | { kind: "locked"; lockedUntil: Timestamp };

const minutesAfter = (timestamp: Timestamp, minutes: number): Timestamp =>
	new Date(Date.parse(timestamp) + minutes * 60_000).toISOString();

export const signInGate = (
	state: SignInAttemptState | null,
	now: Timestamp,
): SignInGate =>
	state?.lockedUntil !== null &&
	state?.lockedUntil !== undefined &&
	Date.parse(state.lockedUntil) > Date.parse(now)
		? { kind: "locked", lockedUntil: state.lockedUntil }
		: { kind: "open" };

export const recordSignInFailure = (
	state: SignInAttemptState | null,
	email: string,
	now: Timestamp,
): SignInAttemptState => {
	const current =
		state !== null &&
		Date.parse(now) <
			Date.parse(minutesAfter(state.windowStartedAt, SIGN_IN_WINDOW_MINUTES))
			? state
			: null;
	const failureCount = current === null ? 1 : current.failureCount + 1;
	return {
		email,
		failureCount,
		windowStartedAt: current === null ? now : current.windowStartedAt,
		lockedUntil:
			failureCount >= SIGN_IN_FAILURE_LIMIT
				? minutesAfter(now, SIGN_IN_LOCK_MINUTES)
				: null,
	};
};
