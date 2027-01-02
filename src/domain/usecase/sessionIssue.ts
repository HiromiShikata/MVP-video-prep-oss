import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { TokenGenerator } from "./adapter-interface/external/TokenGenerator";
import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { Clock } from "./adapter-interface/external/Clock";
import type {
	Session,
	SessionRepository,
} from "./adapter-interface/repository/SessionRepository";
import { addSecondsToTimestamp } from "../entity/timestamp";

export const sessionLifetimeSeconds = 60 * 60 * 24 * 30;

export type SessionIssueDependencies = {
	sessionRepository: SessionRepository;
	tokenGenerator: TokenGenerator;
	tokenHasher: TokenHasher;
	idGenerator: IdGenerator;
	clock: Clock;
};

export type IssuedSession = { session: Session; token: string };

export const issueSession = async (
	dependencies: SessionIssueDependencies,
	userId: string,
): Promise<IssuedSession> => {
	const now = dependencies.clock.now();
	const token = dependencies.tokenGenerator.generate();
	const expiresAt = addSecondsToTimestamp(now, sessionLifetimeSeconds);
	if (!expiresAt.ok) {
		throw new Error(expiresAt.error.reason);
	}
	const session: Session = {
		id: dependencies.idGenerator.generate(),
		userId,
		tokenHash: await dependencies.tokenHasher.hash(token),
		expiresAt: expiresAt.value,
		createdAt: now,
	};
	await dependencies.sessionRepository.save(session);
	return { session, token };
};
