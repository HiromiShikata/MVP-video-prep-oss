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

const minutesAfter = (timestamp: Timestamp, minutes: number): Timestamp =>
	new Date(Date.parse(timestamp) + minutes * 60_000).toISOString();

// Reserves one sign-in attempt before its password is checked. Returns the
// state to store, or null when the attempt must be refused. Every attempt is
// counted, so a failure cannot be raced past the limit.
export const reserveSignInAttempt = (
	state: SignInAttemptState | null,
	email: string,
	now: Timestamp,
): SignInAttemptState | null => {
	if (
		state?.lockedUntil !== null &&
		state?.lockedUntil !== undefined &&
		Date.parse(state.lockedUntil) > Date.parse(now)
	) {
		return null;
	}
	const current =
		state !== null &&
		Date.parse(now) <
			Date.parse(minutesAfter(state.windowStartedAt, SIGN_IN_WINDOW_MINUTES))
			? state
			: null;
	if (current !== null && current.failureCount >= SIGN_IN_FAILURE_LIMIT) {
		return null;
	}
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
