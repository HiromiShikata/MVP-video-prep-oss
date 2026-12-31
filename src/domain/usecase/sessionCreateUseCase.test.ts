import { describe, expect, it } from "vitest";
import type { User } from "../entity/user";
import { SessionCreateUseCase } from "./sessionCreateUseCase";
import { SessionGetUseCase } from "./sessionGetUseCase";
import {
	FixedClock,
	InMemorySessionRepository,
	InMemoryUserRepository,
	PrefixPasswordHasher,
	PrefixTokenHasher,
	SequenceIdGenerator,
	SequenceTokenGenerator,
} from "./testDoubles";

const user: User = {
	id: "user-1",
	email: "owner@example.com",
	name: "Owner",
	displayLanguage: "ja",
	passwordHash: "pw(correct-password)",
	accountKind: "member",
};

const setup = () => {
	const userRepository = new InMemoryUserRepository();
	const sessionRepository = new InMemorySessionRepository();
	const shared = {
		userRepository,
		passwordHasher: new PrefixPasswordHasher(),
		sessionRepository,
		tokenGenerator: new SequenceTokenGenerator(),
		tokenHasher: new PrefixTokenHasher(),
		idGenerator: new SequenceIdGenerator(),
		clock: new FixedClock("2026-12-31T00:00:00.000Z"),
	};
	void userRepository.save(user);
	return { shared, sessionRepository, create: SessionCreateUseCase(shared) };
};

describe("SessionCreateUseCase", () => {
	it("issues a token and stores only its hash", async () => {
		const { create, sessionRepository } = setup();
		const result = await create({
			email: " Owner@Example.com ",
			password: "correct-password",
		});
		expect(result).toEqual({ ok: true, value: { user, token: "token-1" } });
		const stored = [...sessionRepository.sessions.values()];
		expect(stored).toHaveLength(1);
		expect(stored[0]?.tokenHash).toBe("hash(token-1)");
		expect(JSON.stringify(stored)).not.toContain('token-1"');
	});

	it.each([
		{
			name: "unknown email",
			email: "nobody@example.com",
			password: "correct-password",
		},
		{
			name: "wrong password",
			email: "owner@example.com",
			password: "wrong-password",
		},
		{
			name: "malformed email",
			email: "not-an-email",
			password: "correct-password",
		},
	])("refuses $name with the same answer", async ({ email, password }) => {
		const { create } = setup();
		expect(await create({ email, password })).toEqual({
			ok: false,
			error: { reason: "invalid_credentials" },
		});
	});
});

describe("SessionGetUseCase", () => {
	it.each([
		{ name: "an unknown token", stored: false, expired: false, refused: true },
		{ name: "an expired session", stored: true, expired: true, refused: true },
		{ name: "a live session", stored: true, expired: false, refused: false },
	])("judges $name", async ({ stored, expired, refused }) => {
		const { create, shared, sessionRepository } = setup();
		if (!stored) {
			const get = SessionGetUseCase({
				sessionRepository,
				userRepository: shared.userRepository,
				tokenHasher: shared.tokenHasher,
				clock: shared.clock,
			});
			expect((await get("token-unknown")).ok).toBe(false);
			return;
		}
		await create({ email: user.email, password: "correct-password" });
		const clock = expired
			? new FixedClock("2027-02-01T00:00:00.000Z")
			: shared.clock;
		const get = SessionGetUseCase({
			sessionRepository,
			userRepository: shared.userRepository,
			tokenHasher: shared.tokenHasher,
			clock,
		});
		expect((await get("token-1")).ok).toBe(!refused);
	});
});
