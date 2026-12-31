import type { Timestamp } from "../../../entity/timestamp";

export type Session = {
	id: string;
	userId: string;
	tokenHash: string;
	expiresAt: Timestamp;
	createdAt: Timestamp;
};

export interface SessionRepository {
	findByTokenHash(tokenHash: string): Promise<Session | null>;
	save(session: Session): Promise<void>;
	delete(sessionId: string): Promise<void>;
	deleteByUserExcept?(
		userId: string,
		keepSessionId: string | null,
	): Promise<void>;
}
