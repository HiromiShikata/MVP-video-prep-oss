import type { UserRepository } from "./adapter-interface/repository/UserRepository";
import type { User } from "../entity/user";
import { type DomainResult, fail, succeed } from "../result";

export type ProfileUpdateUseCaseDependencies = {
	userRepository: UserRepository;
};

export type ProfileUpdateInput = {
	user: User;
	name?: string;
};

export type ProfileUpdateError = { reason: "name_empty" };

export const ProfileUpdateUseCase =
	(dependencies: ProfileUpdateUseCaseDependencies) =>
	async (
		input: ProfileUpdateInput,
	): Promise<DomainResult<User, ProfileUpdateError>> => {
		const name = input.name === undefined ? input.user.name : input.name.trim();
		if (name === "") {
			return fail({ reason: "name_empty" });
		}
		const updated: User = {
			...input.user,
			name,
		};
		await dependencies.userRepository.save(updated);
		return succeed(updated);
	};
