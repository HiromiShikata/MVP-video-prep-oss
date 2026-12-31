import { describe, expect, it } from "vitest";
import type { User } from "../entity/user";
import type { SessionRepository } from "./adapter-interface/repository/SessionRepository";
import { ProfilePasswordUpdateUseCase } from "./profilePasswordUpdateUseCase";
import { InMemoryUserRepository, PrefixPasswordHasher } from "./testDoubles";

class Sessions implements SessionRepository {
	readonly deletedByUserExceptCalls: {
		userId: string;
		keepSessionId: string | null;
	}[] = [];
	async findByTokenHash() {
		return null;
	}
	async save() {}
	async delete() {}
	async deleteByUserExcept(userId: string, keepSessionId: string | null) {
		this.deletedByUserExceptCalls.push({ userId, keepSessionId });
	}
}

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
			const sessionRepository = new Sessions();
			void userRepository.save(user);
			const update = ProfilePasswordUpdateUseCase({
				userRepository,
				sessionRepository,
				passwordHasher: new PrefixPasswordHasher(),
			});
			expect(
				await update({
					user,
					currentPassword,
					newPassword,
					currentSessionId: null,
				}),
			).toEqual({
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
		const sessionRepository = new Sessions();
		void userRepository.save(user);
		const update = ProfilePasswordUpdateUseCase({
			userRepository,
			sessionRepository,
			passwordHasher: new PrefixPasswordHasher(),
		});
		expect(
			await update({
				user,
				currentPassword: "old-password",
				newPassword: "new-password-1",
				currentSessionId: "session-current",
			}),
		).toEqual({ ok: true, value: null });
		expect((await userRepository.findById("user-1"))?.passwordHash).toBe(
			"pw(new-password-1)",
		);
		expect(sessionRepository.deletedByUserExceptCalls).toEqual([
			{ userId: "user-1", keepSessionId: "session-current" },
		]);
	});
});
