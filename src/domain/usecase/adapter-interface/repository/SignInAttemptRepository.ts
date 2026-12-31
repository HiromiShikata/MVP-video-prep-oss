import type { SignInAttemptState } from "../../../entity/signInAttempt";

export interface SignInAttemptRepository {
	findByEmail(email: string): Promise<SignInAttemptState | null>;
	save(state: SignInAttemptState): Promise<void>;
	deleteByEmail(email: string): Promise<void>;
}
