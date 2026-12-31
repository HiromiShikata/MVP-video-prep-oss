import type { Clock } from "./adapter-interface/external/Clock";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type {
	Session,
	SessionRepository,
} from "./adapter-interface/repository/SessionRepository";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import { timestampToEpochMilliseconds } from "../entity/timestamp";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";

export type SessionGetUseCaseDependencies = {
	sessionRepository: SessionRepository;
	userRepository: UserRepository;
	tokenHasher: TokenHasher;
	clock: Clock;
};

export type SessionGetOutput = { session: Session; user: User };

export type SessionGetError = { reason: "unauthenticated" };

export const SessionGetUseCase =
	(dependencies: SessionGetUseCaseDependencies) =>
	async (
		token: string,
	): Promise<DomainResult<SessionGetOutput, SessionGetError>> => {
		const session = await dependencies.sessionRepository.findByTokenHash(
			await dependencies.tokenHasher.hash(token),
		);
		if (session === null) {
			return fail({ reason: "unauthenticated" });
		}
		const isExpired =
			timestampToEpochMilliseconds(dependencies.clock.now()) >=
			timestampToEpochMilliseconds(session.expiresAt);
		if (isExpired) {
			return fail({ reason: "unauthenticated" });
		}
		const user = await dependencies.userRepository.findById(session.userId);
		if (user === null) {
			return fail({ reason: "unauthenticated" });
		}
		return succeed({ session, user });
	};
