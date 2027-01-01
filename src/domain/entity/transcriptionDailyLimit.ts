import type { Timestamp } from "./timestamp";

export const TRANSCRIPTION_DAILY_LIMIT_MINUTES_DEFAULT = 180;

/** The audio seconds the whole application may transcribe per UTC day. An unset value takes the default; a value that is not a positive integer is refused. */
export const transcriptionDailyLimitSeconds = (
	minutesFromEnv: string | undefined,
): number => {
	if (minutesFromEnv === undefined || minutesFromEnv === "")
		return TRANSCRIPTION_DAILY_LIMIT_MINUTES_DEFAULT * 60;
	if (!/^[1-9]\d*$/.test(minutesFromEnv))
		throw new Error(
			`TRANSCRIPTION_DAILY_LIMIT_MINUTES must be a positive integer, got: ${minutesFromEnv}`,
		);
	return Number(minutesFromEnv) * 60;
};

/** The UTC calendar day (YYYY-MM-DD) that a timestamp falls on. */
export const transcriptionUsageDay = (now: Timestamp): string =>
	now.slice(0, 10);

/** Audio seconds charged for one transcription, rounded up. */
export const transcriptionSecondsOf = (durationMs: number): number =>
	Math.ceil(durationMs / 1000);
