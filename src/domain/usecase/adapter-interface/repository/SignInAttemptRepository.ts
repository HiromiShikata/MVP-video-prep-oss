import type { Timestamp } from "../../../entity/timestamp";

export interface SignInAttemptRepository {
	// Counts one attempt atomically. Returns false when the attempt is refused.
	reserveAttempt(email: string, now: Timestamp): Promise<boolean>;
	deleteByEmail(email: string): Promise<void>;
}
