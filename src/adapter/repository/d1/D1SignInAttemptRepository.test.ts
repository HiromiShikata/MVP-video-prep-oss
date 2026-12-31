import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { D1SignInAttemptRepository } from "./D1SignInAttemptRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

describe("D1SignInAttemptRepository", () => {
	it("stores one attempt record per email, reads it back, and deletes it", async () => {
		const repository = new D1SignInAttemptRepository(local.env.DB);
		const state = {
			email: "owner@example.com",
			failureCount: 5,
			windowStartedAt: "2026-12-31T00:00:00.000Z",
			lockedUntil: "2026-12-31T00:19:00.000Z",
		};
		expect(await repository.findByEmail("owner@example.com")).toBeNull();
		await repository.save(state);
		expect(await repository.findByEmail("owner@example.com")).toEqual(state);
		await repository.save({ ...state, failureCount: 1, lockedUntil: null });
		expect(await repository.findByEmail("owner@example.com")).toEqual({
			...state,
			failureCount: 1,
			lockedUntil: null,
		});
		await repository.deleteByEmail("owner@example.com");
		expect(await repository.findByEmail("owner@example.com")).toBeNull();
	});
});
