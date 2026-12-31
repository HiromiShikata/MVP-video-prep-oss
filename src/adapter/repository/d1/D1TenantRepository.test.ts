import { describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { D1TenantRepository } from "./D1TenantRepository";

describe("D1TenantRepository", () => {
	it("round-trips a tenant and scopes lookup by id", async () => {
		const { env, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		try {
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
