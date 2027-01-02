import type { Timestamp } from "./timestamp";

export const TRANSCRIPTION_DAILY_LIMIT_MINUTES_DEFAULT = 180;

export const transcriptionDailyLimitSeconds = (
	minutesFromEnv: string | null,
): number => {
	if (minutesFromEnv === null || minutesFromEnv === "")
		return TRANSCRIPTION_DAILY_LIMIT_MINUTES_DEFAULT * 60;
	if (!/^[1-9]\d*$/.test(minutesFromEnv))
		throw new Error(
			`TRANSCRIPTION_DAILY_LIMIT_MINUTES must be a positive integer, got: ${minutesFromEnv}`,
		);
	return Number(minutesFromEnv) * 60;
};

export const transcriptionUsageDay = (now: Timestamp): string =>
	now.slice(0, 10);

export const transcriptionSecondsOf = (durationMs: number): number =>
	Math.ceil(durationMs / 1000);
