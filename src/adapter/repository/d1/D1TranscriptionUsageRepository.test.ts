import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { D1TranscriptionUsageRepository } from "./D1TranscriptionUsageRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

describe("D1TranscriptionUsageRepository", () => {
	it("reserves seconds per UTC day up to the limit and never beyond it", async () => {
		const repository = new D1TranscriptionUsageRepository(local.env.DB);
		expect(await repository.reserveSeconds("2026-12-30", 3_600, 3_600)).toBe(
			true,
		);
		expect(await repository.reserveSeconds("2026-12-30", 1, 3_600)).toBe(false);
		expect(await repository.reserveSeconds("2026-12-31", 1, 3_600)).toBe(true);
	});

	it("grants exactly the reservations that fit when several arrive at once", async () => {
		const repository = new D1TranscriptionUsageRepository(local.env.DB);
		const grants = await Promise.all(
			[0, 1, 2, 3].map(() =>
				repository.reserveSeconds("2027-01-01", 3_600, 10_800),
			),
		);
		expect(grants.filter(Boolean)).toHaveLength(3);
	});
});
