import { describe, expect, it } from "vitest";
import { suspendTenantUser, type TenantUser } from "./tenantUser";

const active: TenantUser = {
	id: "tenant-user-1",
	tenantId: "tenant-1",
	userId: "user-1",
	status: "active",
};
const suspended: TenantUser = { ...active, status: "suspended" };

describe("suspendTenantUser", () => {
	it("suspends an active member and rejects suspending a suspended member", () => {
		const cases = [
			{
				name: "active member",
				input: active,
				expectedStatus: "suspended",
				expectedReason: null,
			},
			{
				name: "suspended member",
				input: suspended,
				expectedStatus: null,
				expectedReason: "already_suspended",
			},
		];
		const results = cases.map((c) => {
			const result = suspendTenantUser(c.input);
			return {
				name: c.name,
				status: result.ok ? result.value.status : null,
				reason: result.ok ? null : result.error.reason,
			};
		});
		expect(results).toEqual(
			cases.map((c) => ({
				name: c.name,
				status: c.expectedStatus,
				reason: c.expectedReason,
			})),
		);
	});
});
