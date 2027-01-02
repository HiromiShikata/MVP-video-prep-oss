import { describe, expect, it } from "vitest";
import { invitationView } from "./serialize";

describe("invitation list item serialization", () => {
	it("returns the invited email without exposing the token or its hash", () => {
		const item = invitationView(
			{
				invitation: {
					id: "invitation-1",
					tenantId: "tenant-a",
					email: "invitee@example.com",
					tokenHash: "hash-must-not-leak",
					expiresAt: "2027-01-07T00:00:00.000Z",
					cancelledAt: null,
					usedAt: null,
				},
				assignment: { roleId: "role-a", organizationIds: [] },
			},
			"valid",
		);

		expect(item).toEqual({
			id: "invitation-1",
			tenantId: "tenant-a",
			email: "invitee@example.com",
			expiresAt: "2027-01-07T00:00:00.000Z",
			cancelledAt: null,
			usedAt: null,
			roleId: "role-a",
			organizationIds: [],
			state: "valid",
		});
		expect(item).not.toHaveProperty("token");
		expect(item).not.toHaveProperty("tokenHash");
	});
});
