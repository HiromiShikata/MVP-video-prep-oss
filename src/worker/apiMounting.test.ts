import { describe, expect, it } from "vitest";
import worker from "./index";

const origin = "https://stylecut.test";

describe("worker API mounting", () => {
	it.each([
		["GET", "/api/session"],
		["PATCH", "/api/profile"],
		["PATCH", "/api/profile/password"],
		["GET", "/api/tenants"],
		["POST", "/api/tenants"],
		["GET", "/api/tenants/tenant-a"],
		["PATCH", "/api/tenants/tenant-a"],
		["GET", "/api/tenants/tenant-a/invitations"],
		["POST", "/api/tenants/tenant-a/invitations"],
		["POST", "/api/tenants/tenant-a/invitations/invitation-a/cancel"],
		["GET", "/api/tenants/tenant-a/users"],
		["PATCH", "/api/tenants/tenant-a/users/user-a"],
		["GET", "/api/tenants/tenant-a/organizations"],
		["POST", "/api/tenants/tenant-a/organizations"],
		["PATCH", "/api/tenants/tenant-a/organizations/organization-a"],
		["GET", "/api/tenants/tenant-a/roles"],
		["POST", "/api/tenants/tenant-a/roles"],
		["PATCH", "/api/tenants/tenant-a/roles/role-a"],
		["DELETE", "/api/tenants/tenant-a/roles/role-a"],
		["POST", "/api/tenants/tenant-a/user-imports"],
	] as const)("mounts %s %s", async (method, path) => {
		const response = await worker.request(`${origin}${path}`, {
			method,
			headers: { origin },
		});
		expect(response.status).toBe(401);
		expect(await response.json()).toMatchObject({
			error: { code: "unauthenticated" },
		});
	});

	it("returns a non-JSON 404 for an unknown API path", async () => {
		const response = await worker.request(`${origin}/api/unknown-path`, {
			headers: { origin },
		});
		expect(response.status).toBe(404);
		expect(response.headers.get("content-type")).not.toContain(
			"application/json",
		);
	});
});
