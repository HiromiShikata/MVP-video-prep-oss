export interface TranscriptionUsageRepository {
	/** Adds the seconds to the day's total only when the total stays within the limit, and reports whether it did. The check and the add are one atomic step. */
	reserveSeconds(
		utcDay: string,
		seconds: number,
		limitSeconds: number,
	): Promise<boolean>;
}
