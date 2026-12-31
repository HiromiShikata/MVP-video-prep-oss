import type { SignInAttemptState } from "../../../domain/entity/signInAttempt";
import type { SignInAttemptRepository } from "../../../domain/usecase/adapter-interface/repository/SignInAttemptRepository";

type SignInAttemptRow = {
	email: string;
	failure_count: number;
	window_started_at: string;
	locked_until: string | null;
};

const toState = (row: SignInAttemptRow): SignInAttemptState => ({
	email: row.email,
	failureCount: row.failure_count,
	windowStartedAt: row.window_started_at,
	lockedUntil: row.locked_until,
});

export class D1SignInAttemptRepository implements SignInAttemptRepository {
	constructor(private readonly db: D1Database) {}

	async findByEmail(email: string): Promise<SignInAttemptState | null> {
		const row = await this.db
			.prepare("SELECT * FROM sign_in_attempts WHERE email = ?")
			.bind(email)
			.first<SignInAttemptRow>();
		return row === null ? null : toState(row);
	}

	async save(state: SignInAttemptState): Promise<void> {
		await this.db
			.prepare(
				"INSERT OR REPLACE INTO sign_in_attempts (email, failure_count, window_started_at, locked_until) VALUES (?, ?, ?, ?)",
			)
			.bind(
				state.email,
				state.failureCount,
				state.windowStartedAt,
				state.lockedUntil,
			)
			.run();
	}

	async deleteByEmail(email: string): Promise<void> {
		await this.db
			.prepare("DELETE FROM sign_in_attempts WHERE email = ?")
			.bind(email)
			.run();
	}
}
