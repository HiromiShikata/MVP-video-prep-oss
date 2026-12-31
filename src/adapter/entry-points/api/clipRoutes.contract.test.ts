import { Hono } from "hono";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PermissionActor } from "../../../domain/entity/permissionDecision";
import type { WorkerEnv } from "../../../worker/env";
import { openLocalEnv } from "../../repository/d1/testDatabase";
import { clipRoutes } from "./clipRoutes";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations: ["view", "register"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};

const host = new Hono<{
	Bindings: WorkerEnv;
	Variables: { actor: PermissionActor | undefined };
}>();
host.use(async (c, next) => {
	c.set("actor", c.req.header("x-test-anonymous") ? undefined : actor);
	return next();
});
host.route("/api/tenants/:tenantId", clipRoutes);

const envOf = (): WorkerEnv =>
	({ ...local.env, CLIP_QUEUE: {} as never }) as WorkerEnv;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

beforeEach(async () => {
	await local.env.DB.prepare("DELETE FROM source_media").run();
});

describe("Part A item 1: clip errors use the common envelope", () => {
	it("answers an unauthenticated request with the envelope", async () => {
		const response = await host.request(
			"/api/tenants/tenant-a/dashboard",
			{ headers: { "x-test-anonymous": "1" } },
			envOf(),
		);
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({
			error: { code: "unauthenticated" },
		});
	});

	it("names a rejected body in detail, not in message", async () => {
		const response = await host.request(
			"/api/tenants/tenant-a/clip-candidates/c-1",
			{
				method: "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ action: "unknown" }),
			},
			envOf(),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			error: { code: "invalid_input", detail: "update" },
		});
	});
});
