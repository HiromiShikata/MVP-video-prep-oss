export interface TranscriptionUsageRepository {
	reserveSeconds(
		utcDay: string,
		seconds: number,
		limitSeconds: number,
	): Promise<boolean>;
}
