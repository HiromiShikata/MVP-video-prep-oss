import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { D1TenantRepository } from "./D1TenantRepository";
import type { Env } from "../../../worker/env";

vi.setConfig({ testTimeout: 30_000 });

const isD1Database = (value: unknown): value is D1Database =>
	typeof value === "object" && value !== null;
const isR2Bucket = (value: unknown): value is R2Bucket =>
	typeof value === "object" && value !== null;
const isAi = (value: unknown): value is Ai =>
	typeof value === "object" && value !== null;
const toEnv = (env: Record<string, unknown>): Env => {
	if (!isD1Database(env.DB)) throw new Error("Missing DB binding");
	if (!isR2Bucket(env.MEDIA)) throw new Error("Missing MEDIA binding");
	if (!isAi(env.AI)) throw new Error("Missing AI binding");
	return { DB: env.DB, MEDIA: env.MEDIA, AI: env.AI };
};

type Platform = Awaited<ReturnType<typeof getPlatformProxy>>;
let platform: Platform | undefined;

// The runtime starts once in beforeAll, outside the test's time limit, which a loaded host otherwise exhausts.
beforeAll(async () => {
	platform = await getPlatformProxy({
		persist: false,
		remoteBindings: false,
	});
});

afterAll(async () => {
	await platform?.dispose();
});

describe("D1TenantRepository", () => {
	it("round-trips a tenant and scopes lookup by id", async () => {
		if (platform === undefined) throw new Error("Platform was not started");
		const env = toEnv(platform.env as Record<string, unknown>);
		await env.DB.prepare(
			"CREATE TABLE tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL, source_media_retention_days INTEGER NOT NULL, created_at TEXT NOT NULL)",
		).run();
		const repository = new D1TenantRepository(env.DB);
		const tenant = {
			id: "tenant-a",
			name: "Example Tenant",
			status: "active" as const,
			sourceMediaRetentionDays: 30,
			createdAt: "2026-01-01T00:00:00Z",
		};
		await repository.save(tenant);
		expect(await repository.findById("tenant-a")).toEqual(tenant);
		expect(await repository.findById("tenant-b")).toBeNull();
	});
});
