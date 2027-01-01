import { describe, expect, it } from "vitest";
import type { User } from "../entity/user";
import { SessionCreateUseCase } from "./sessionCreateUseCase";
import { SessionGetUseCase } from "./sessionGetUseCase";
import {
	FixedClock,
	InMemorySessionRepository,
	InMemorySignInAttemptRepository,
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
		signInAttemptRepository: new InMemorySignInAttemptRepository(),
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

describe("SessionCreateUseCase sign-in attempt limit", () => {
	const start = Date.parse("2026-12-31T00:00:00.000Z");
	const at = (minutes: number, seconds = 0) =>
		new Date(start + (minutes * 60 + seconds) * 1000).toISOString();
	type Step = {
		minutes: number;
		seconds?: number;
		email?: string;
		password: string;
		expect: "ok" | "invalid_credentials" | "too_many_sign_in_attempts";
	};
	const wrong = (minutes: number, seconds = 0, email?: string): Step => ({
		minutes,
		seconds,
		email,
		password: "wrong-password",
		expect: "invalid_credentials",
	});
	const right = (minutes: number, seconds = 0): Step => ({
		minutes,
		seconds,
		password: "correct-password",
		expect: "ok",
	});
	const locked = (minutes: number, seconds = 0): Step => ({
		minutes,
		seconds,
		password: "correct-password",
		expect: "too_many_sign_in_attempts",
	});
	it.each([
		{
			name: "five wrong passwords refuse the correct password for 15 minutes",
			steps: [
				wrong(0),
				wrong(0, 1),
				wrong(0, 2),
				wrong(0, 3),
				wrong(0, 4),
				locked(1),
			],
		},
		{
			name: "an unknown email is refused the same way",
			steps: [
				...[0, 1, 2, 3, 4].map((second) =>
					wrong(0, second, "nobody@example.com"),
				),
				{
					minutes: 1,
					email: "nobody@example.com",
					password: "any-password",
					expect: "too_many_sign_in_attempts" as const,
				},
			],
		},
		{
			name: "a success clears the count",
			steps: [
				wrong(0),
				wrong(0, 1),
				wrong(0, 2),
				wrong(0, 3),
				right(0, 4),
				wrong(0, 5),
				wrong(0, 6),
				wrong(0, 7),
				wrong(0, 8),
				right(0, 9),
			],
		},
		{
			name: "the lock ends 15 minutes after the fifth failure",
			steps: [
				wrong(0),
				wrong(0, 1),
				wrong(0, 2),
				wrong(0, 3),
				wrong(0, 4),
				locked(14, 59),
				right(15, 4),
			],
		},
		{
			name: "failures outside the 15-minute window do not add up",
			steps: [
				wrong(0),
				wrong(0, 1),
				wrong(0, 2),
				wrong(0, 3),
				wrong(15, 1),
				wrong(15, 2),
				wrong(15, 3),
				wrong(15, 4),
				right(15, 5),
			],
		},
	])("$name", async ({ steps }) => {
		let now = at(0);
		const userRepository = new InMemoryUserRepository();
		void userRepository.save(user);
		const create = SessionCreateUseCase({
			userRepository,
			passwordHasher: new PrefixPasswordHasher(),
			sessionRepository: new InMemorySessionRepository(),
			tokenGenerator: new SequenceTokenGenerator(),
			tokenHasher: new PrefixTokenHasher(),
			idGenerator: new SequenceIdGenerator(),
			clock: { now: () => now },
			signInAttemptRepository: new InMemorySignInAttemptRepository(),
		});
		for (const step of steps) {
			now = at(step.minutes, step.seconds ?? 0);
			const result = await create({
				email: step.email ?? user.email,
				password: step.password,
			});
			const outcome = result.ok ? "ok" : result.error.reason;
			expect({ at: now, outcome }).toEqual({ at: now, outcome: step.expect });
		}
	});
});

describe("SessionCreateUseCase for a suspended user", () => {
	const membership = (status: "active" | "suspended") => ({
		id: "member-1",
		tenantId: "tenant-a",
		userId: "user-1",
		status,
	});
	const setupWith = (memberships: ReturnType<typeof membership>[]) => {
		const userRepository = new InMemoryUserRepository();
		const sessionRepository = new InMemorySessionRepository();
		void userRepository.save(user);
		const create = SessionCreateUseCase({
			userRepository,
			passwordHasher: new PrefixPasswordHasher(),
			sessionRepository,
			tokenGenerator: new SequenceTokenGenerator(),
			tokenHasher: new PrefixTokenHasher(),
			idGenerator: new SequenceIdGenerator(),
			clock: new FixedClock("2026-12-31T00:00:00.000Z"),
			signInAttemptRepository: new InMemorySignInAttemptRepository(),
			tenantUserRepository: {
				findAllByUser: async () => memberships,
			},
		});
		return { create, sessionRepository };
	};

	it("refuses a suspended user with the correct password as a wrong password", async () => {
		const { create, sessionRepository } = setupWith([membership("suspended")]);
		expect(
			await create({
				email: "owner@example.com",
				password: "correct-password",
			}),
		).toEqual({ ok: false, error: { reason: "invalid_credentials" } });
		expect(sessionRepository.sessions.size).toBe(0);
	});

	it("allows the user again once the membership is active", async () => {
		const { create } = setupWith([membership("active")]);
		const result = await create({
			email: "owner@example.com",
			password: "correct-password",
		});
		expect(result.ok).toBe(true);
	});
});
