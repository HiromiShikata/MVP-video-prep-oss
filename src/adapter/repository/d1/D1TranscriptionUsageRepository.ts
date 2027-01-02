import type { TranscriptionUsageRepository } from "../../../domain/usecase/adapter-interface/repository/TranscriptionUsageRepository";

export class D1TranscriptionUsageRepository
	implements TranscriptionUsageRepository
{
	constructor(private readonly db: D1Database) {}

	async reserveSeconds(
		utcDay: string,
		seconds: number,
		limitSeconds: number,
	): Promise<boolean> {
		const [, update] = await this.db.batch([
			this.db
				.prepare(
					"INSERT INTO transcription_daily_usage (utc_day, seconds_used) VALUES (?, 0) ON CONFLICT (utc_day) DO NOTHING",
				)
				.bind(utcDay),
			this.db
				.prepare(
					"UPDATE transcription_daily_usage SET seconds_used = seconds_used + ? WHERE utc_day = ? AND seconds_used + ? <= ?",
				)
				.bind(seconds, utcDay, seconds, limitSeconds),
		]);
		return (update?.meta.changes ?? 0) > 0;
	}
}
