import type { PasswordHasher } from "./adapter-interface/external/PasswordHasher";
import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";
import {
	judgeUserPassword,
	type UserPasswordPolicyError,
} from "./userPasswordPolicy";

export type ProfilePasswordUpdateUseCaseDependencies = {
	userRepository: UserRepository;
	passwordHasher: PasswordHasher;
	sessionRepository: SessionRepository;
};

export type ProfilePasswordUpdateInput = {
	user: User;
	currentPassword: string;
	newPassword: string;
	currentSessionId: string | null;
};

export type ProfilePasswordUpdateError =
	{ reason: "current_password_mismatch" } | UserPasswordPolicyError;

export const ProfilePasswordUpdateUseCase =
	(dependencies: ProfilePasswordUpdateUseCaseDependencies) =>
	async (
		input: ProfilePasswordUpdateInput,
	): Promise<DomainResult<null, ProfilePasswordUpdateError>> => {
		const { user } = input;
		const matches =
			user.passwordHash !== null &&
			(await dependencies.passwordHasher.verify(
				input.currentPassword,
				user.passwordHash,
			));
		if (!matches) {
			return fail({ reason: "current_password_mismatch" });
		}
		const policy = judgeUserPassword(input.newPassword);
		if (!policy.ok) {
			return fail(policy.error);
		}
		const passwordHash = await dependencies.passwordHasher.hash(policy.value);
		await dependencies.userRepository.save({ ...user, passwordHash });
		await dependencies.sessionRepository.deleteByUserExcept?.(
			user.id,
			input.currentSessionId,
		);
		return succeed(null);
	};
