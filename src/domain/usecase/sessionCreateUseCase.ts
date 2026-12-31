import type { Clock } from "./adapter-interface/external/Clock";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { PasswordHasher } from "./adapter-interface/external/PasswordHasher";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { SignInAttemptRepository } from "./adapter-interface/repository/SignInAttemptRepository";
import { recordSignInFailure, signInGate } from "../entity/signInAttempt";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";
import { issueSession } from "./sessionIssue";
import { normalizeEmailAddress } from "./emailAddress";

export type SessionCreateUseCaseDependencies = {
	userRepository: UserRepository;
	passwordHasher: PasswordHasher;
	sessionRepository: SessionRepository;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	idGenerator: IdGenerator;
	clock: Clock;
	signInAttemptRepository: SignInAttemptRepository;
};

export type SessionCreateInput = { email: string; password: string };

export type SessionCreateOutput = { user: User; token: string };

export type SessionCreateError =
	{ reason: "invalid_credentials" } | { reason: "too_many_sign_in_attempts" };

export const SessionCreateUseCase =
	(dependencies: SessionCreateUseCaseDependencies) =>
	async (
		input: SessionCreateInput,
	): Promise<DomainResult<SessionCreateOutput, SessionCreateError>> => {
		const invalid = fail<SessionCreateError>({
			reason: "invalid_credentials",
		});
		const email = normalizeEmailAddress(input.email);
		if (!email.ok) {
			return invalid;
		}
		const now = dependencies.clock.now();
		const attempt = await dependencies.signInAttemptRepository.findByEmail(
			email.value,
		);
		if (signInGate(attempt, now).kind === "locked") {
			return fail<SessionCreateError>({ reason: "too_many_sign_in_attempts" });
		}
		const recordFailure = () =>
			dependencies.signInAttemptRepository.save(
				recordSignInFailure(attempt, email.value, now),
			);
		const user = await dependencies.userRepository.findByEmail(email.value);
		if (user === null || user.passwordHash === null) {
			// Hash anyway so that an unknown email takes as long as a wrong password.
			await dependencies.passwordHasher.hash(input.password);
			await recordFailure();
			return invalid;
		}
		const matches = await dependencies.passwordHasher.verify(
			input.password,
			user.passwordHash,
		);
		if (!matches) {
			await recordFailure();
			return invalid;
		}
		await dependencies.signInAttemptRepository.deleteByEmail(email.value);
		const issued = await issueSession(dependencies, user.id);
		return succeed({ user, token: issued.token });
	};
