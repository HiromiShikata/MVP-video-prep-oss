import { describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { D1TenantRepository } from "./D1TenantRepository";

vi.setConfig({ testTimeout: 30_000 });

describe("D1TenantRepository", () => {
	it("round-trips a tenant and scopes lookup by id", async () => {
		const { env, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		try {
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
		} finally {
			await dispose();
		}
	});
});
