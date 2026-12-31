import type { TokenHasher } from "./adapter-interface/external/TokenHasher";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";

export type SessionDeleteUseCaseDependencies = {
	sessionRepository: SessionRepository;
	tokenHasher: TokenHasher;
};

export const SessionDeleteUseCase =
	(dependencies: SessionDeleteUseCaseDependencies) =>
	async (token: string): Promise<void> => {
		const session = await dependencies.sessionRepository.findByTokenHash(
			await dependencies.tokenHasher.hash(token),
		);
		if (session !== null) {
			await dependencies.sessionRepository.delete(session.id);
		}
	};
