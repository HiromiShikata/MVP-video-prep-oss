import { describe, expect, it } from "vitest";
import type { User } from "../entity/user";
import { ProfilePasswordUpdateUseCase } from "./profilePasswordUpdateUseCase";
import { InMemoryUserRepository, PrefixPasswordHasher } from "./testDoubles";

const user: User = {
	id: "user-1",
	email: "m@example.com",
	name: "M",
	displayLanguage: "ja",
	passwordHash: "pw(old-password)",
	accountKind: "member",
};

describe("ProfilePasswordUpdateUseCase", () => {
	it.each([
		{
			name: "a wrong current password",
			currentPassword: "wrong-password",
			newPassword: "new-password-1",
			reason: "current_password_mismatch",
		},
		{
			name: "a new password that is too short",
			currentPassword: "old-password",
			newPassword: "short",
			reason: "password_too_short",
		},
	])(
		"refuses $name without changing the stored hash",
		async ({ currentPassword, newPassword, reason }) => {
			const userRepository = new InMemoryUserRepository();
			void userRepository.save(user);
			const update = ProfilePasswordUpdateUseCase({
				userRepository,
				passwordHasher: new PrefixPasswordHasher(),
			});
			expect(await update({ user, currentPassword, newPassword })).toEqual({
				ok: false,
				error: { reason },
			});
			expect((await userRepository.findById("user-1"))?.passwordHash).toBe(
				"pw(old-password)",
			);
		},
	);

	it("stores the new hash when the current password matches", async () => {
		const userRepository = new InMemoryUserRepository();
		void userRepository.save(user);
		const update = ProfilePasswordUpdateUseCase({
			userRepository,
			passwordHasher: new PrefixPasswordHasher(),
		});
		expect(
			await update({
				user,
				currentPassword: "old-password",
				newPassword: "new-password-1",
			}),
		).toEqual({ ok: true, value: null });
		expect((await userRepository.findById("user-1"))?.passwordHash).toBe(
			"pw(new-password-1)",
		);
	});
});
