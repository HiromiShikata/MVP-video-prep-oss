import type { Timestamp } from "../../../entity/timestamp";

export interface SignInAttemptRepository {
	reserveAttempt(email: string, now: Timestamp): Promise<boolean>;
	deleteByEmail(email: string): Promise<void>;
}
