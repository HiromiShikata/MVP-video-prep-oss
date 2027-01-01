import {
	SIGN_IN_FAILURE_LIMIT,
	SIGN_IN_LOCK_MINUTES,
	SIGN_IN_WINDOW_MINUTES,
} from "../../../domain/entity/signInAttempt";
import type { SignInAttemptRepository } from "../../../domain/usecase/adapter-interface/repository/SignInAttemptRepository";

const minutesAfter = (timestamp: string, minutes: number): string =>
	new Date(Date.parse(timestamp) + minutes * 60_000).toISOString();

const minutesBefore = (timestamp: string, minutes: number): string =>
	new Date(Date.parse(timestamp) - minutes * 60_000).toISOString();

export class D1SignInAttemptRepository implements SignInAttemptRepository {
	constructor(private readonly db: D1Database) {}

	// One conditional upsert: it resets an expired window, counts the attempt,
	// sets the lock at the limit, and writes nothing when the attempt is refused.
	// SQLite evaluates the WHERE clause and the SET values against the stored row,
	// so parallel attempts cannot pass the limit.
	async reserveAttempt(email: string, now: string): Promise<boolean> {
		const windowCutoff = minutesBefore(now, SIGN_IN_WINDOW_MINUTES);
		const lockedUntil = minutesAfter(now, SIGN_IN_LOCK_MINUTES);
		const result = await this.db
			.prepare(
				`INSERT INTO sign_in_attempts (email, failure_count, window_started_at, locked_until)
				VALUES (?1, 1, ?2, NULL)
				ON CONFLICT (email) DO UPDATE SET
					failure_count = CASE WHEN sign_in_attempts.window_started_at > ?3
						THEN sign_in_attempts.failure_count + 1 ELSE 1 END,
					window_started_at = CASE WHEN sign_in_attempts.window_started_at > ?3
						THEN sign_in_attempts.window_started_at ELSE ?2 END,
					locked_until = CASE WHEN (CASE WHEN sign_in_attempts.window_started_at > ?3
						THEN sign_in_attempts.failure_count + 1 ELSE 1 END) >= ?5
						THEN ?4 ELSE NULL END
				WHERE (sign_in_attempts.locked_until IS NULL OR sign_in_attempts.locked_until <= ?2)
					AND (sign_in_attempts.window_started_at <= ?3 OR sign_in_attempts.failure_count < ?5)`,
			)
			.bind(email, now, windowCutoff, lockedUntil, SIGN_IN_FAILURE_LIMIT)
			.run();
		return result.meta.changes > 0;
	}

	async deleteByEmail(email: string): Promise<void> {
		await this.db
			.prepare("DELETE FROM sign_in_attempts WHERE email = ?")
			.bind(email)
			.run();
	}
}
