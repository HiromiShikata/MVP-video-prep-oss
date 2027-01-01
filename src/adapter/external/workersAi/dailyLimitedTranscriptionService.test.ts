import { describe, expect, it } from "vitest";
import { succeed, fail } from "../../../domain/result";
import type { TranscriptionService } from "../../../domain/usecase/adapter-interface/external/TranscriptionService";
import type { TranscriptionUsageRepository } from "../../../domain/usecase/adapter-interface/repository/TranscriptionUsageRepository";
import { DailyLimitedTranscriptionService } from "./dailyLimitedTranscriptionService";

const MINUTE_MS = 60_000;
const LIMIT_SECONDS = 180 * 60;

class InMemoryUsage implements TranscriptionUsageRepository {
	readonly totals = new Map<string, number>();
	async reserveSeconds(
		day: string,
		seconds: number,
		limitSeconds: number,
	): Promise<boolean> {
		const used = this.totals.get(day) ?? 0;
		if (used + seconds > limitSeconds) return false;
		this.totals.set(day, used + seconds);
		return true;
	}
}

const setup = (outcomes: readonly ("ok" | "fail")[] = []) => {
	const usage = new InMemoryUsage();
	let calls = 0;
	const inner: TranscriptionService = {
		transcribe: async () => {
			const outcome = outcomes[calls] ?? "ok";
			calls += 1;
			return outcome === "ok"
				? succeed([])
				: fail({ reason: "service_failed" });
		},
	};
	let now = "2026-12-31T10:00:00.000Z";
	const service = new DailyLimitedTranscriptionService({
		inner,
		usage,
		clock: { now: () => now },
		limitSeconds: LIMIT_SECONDS,
	});
	return {
		service,
		usage,
		modelCalls: () => calls,
		setNow: (value: string) => {
			now = value;
		},
	};
};

const chunk = (durationMs: number) => ({
	sourceMediaId: "media-a",
	fileKey: "chunk-a",
	durationMs,
});

describe("DailyLimitedTranscriptionService", () => {
	it.each([
		{
			name: "refuses the chunk that would pass 180 minutes without calling the model",
			outcomes: [] as const,
			durations: [60, 60, 60, 60],
			results: ["ok", "ok", "ok", "daily_limit_reached"],
			modelCalls: 3,
		},
		{
			name: "counts a model call that failed, so the budget is not released",
			outcomes: ["fail"] as const,
			durations: [60, 60, 60, 60],
			results: ["service_failed", "ok", "ok", "daily_limit_reached"],
			modelCalls: 3,
		},
	])("$name", async ({ outcomes, durations, results, modelCalls }) => {
		const { service, modelCalls: calls } = setup([...outcomes]);
		const observed: string[] = [];
		for (const minutes of durations) {
			const result = await service.transcribe(chunk(minutes * MINUTE_MS));
			observed.push(result.ok ? "ok" : result.error.reason);
		}
		expect({ results: observed, modelCalls: calls() }).toEqual({
			results,
			modelCalls,
		});
	});

	it("lets concurrent requests share the limit without exceeding it", async () => {
		const { service, modelCalls } = setup();
		const results = await Promise.all(
			[0, 1, 2, 3].map(() => service.transcribe(chunk(60 * MINUTE_MS))),
		);
		expect(results.filter((result) => result.ok)).toHaveLength(3);
		expect(modelCalls()).toBe(3);
	});

	it("opens a new allowance on the next UTC day", async () => {
		const { service, setNow } = setup();
		for (let index = 0; index < 3; index += 1)
			await service.transcribe(chunk(60 * MINUTE_MS));
		expect(await service.transcribe(chunk(MINUTE_MS))).toEqual({
			ok: false,
			error: { reason: "daily_limit_reached" },
		});
		setNow("2027-01-01T00:00:01.000Z");
		expect((await service.transcribe(chunk(MINUTE_MS))).ok).toBe(true);
	});
});
