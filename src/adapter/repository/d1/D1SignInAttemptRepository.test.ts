import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { D1SignInAttemptRepository } from "./D1SignInAttemptRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
}, 120_000);

afterAll(async () => {
	await local.dispose();
});

describe("D1SignInAttemptRepository", () => {
	it("grants exactly five attempts when failures arrive in parallel", async () => {
		const repository = new D1SignInAttemptRepository(local.env.DB);
		const email = "parallel@example.com";
		const now = "2027-01-01T00:00:00.000Z";
		const granted = await Promise.all(
			Array.from({ length: 12 }, () => repository.reserveAttempt(email, now)),
		);
		expect(granted.filter(Boolean)).toHaveLength(5);
		expect(await repository.reserveAttempt(email, now)).toBe(false);
	});

	it("keeps the lock for 15 minutes, then starts a new window", async () => {
		const repository = new D1SignInAttemptRepository(local.env.DB);
		const email = "lock@example.com";
		const start = "2027-01-01T01:00:00.000Z";
		for (let i = 0; i < 5; i += 1) {
			expect(await repository.reserveAttempt(email, start)).toBe(true);
		}
		expect(
			await repository.reserveAttempt(email, "2027-01-01T01:14:59.000Z"),
		).toBe(false);
		expect(
			await repository.reserveAttempt(email, "2027-01-01T01:15:00.000Z"),
		).toBe(true);
	});

	it("clears the count after a successful sign-in", async () => {
		const repository = new D1SignInAttemptRepository(local.env.DB);
		const email = "success@example.com";
		const now = "2027-01-01T02:00:00.000Z";
		for (let i = 0; i < 4; i += 1) {
			await repository.reserveAttempt(email, now);
		}
		await repository.deleteByEmail(email);
		for (let i = 0; i < 5; i += 1) {
			expect(await repository.reserveAttempt(email, now)).toBe(true);
		}
	});
});
