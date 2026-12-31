import type {
	Session,
	SessionRepository,
} from "../../../domain/usecase/adapter-interface/repository/SessionRepository";

type SessionRow = {
	id: string;
	user_id: string;
	token_hash: string;
	expires_at: string;
	created_at: string;
};

const toSession = (row: SessionRow): Session => ({
	id: row.id,
	userId: row.user_id,
	tokenHash: row.token_hash,
	expiresAt: row.expires_at,
	createdAt: row.created_at,
});

export class D1SessionRepository implements SessionRepository {
	constructor(private readonly db: D1Database) {}

	async findByTokenHash(tokenHash: string): Promise<Session | null> {
		const row = await this.db
			.prepare("SELECT * FROM sessions WHERE token_hash = ?")
			.bind(tokenHash)
			.first<SessionRow>();
		return row === null ? null : toSession(row);
	}

	async save(session: Session): Promise<void> {
		await this.db
			.prepare(
				`INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
				 VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (id) DO NOTHING`,
			)
			.bind(
				session.id,
				session.userId,
				session.tokenHash,
				session.expiresAt,
				session.createdAt,
			)
			.run();
	}

	async delete(sessionId: string): Promise<void> {
		await this.db
			.prepare("DELETE FROM sessions WHERE id = ?")
			.bind(sessionId)
			.run();
	}

	async deleteByUserExcept(
		userId: string,
		keepSessionId: string | null,
	): Promise<void> {
		await this.db
			.prepare(
				"DELETE FROM sessions WHERE user_id = ? AND (? IS NULL OR id <> ?)",
			)
			.bind(userId, keepSessionId, keepSessionId)
			.run();
	}
}
