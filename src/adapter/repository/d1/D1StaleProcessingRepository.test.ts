import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { D1StaleProcessingRepository } from "./D1StaleProcessingRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

const insertMedia = (id: string, tenant: string, state: object) =>
	local.env.DB.prepare(
		"INSERT INTO source_media (id, tenant_id, name, file_key, duration_seconds, processing_state_json, rights_confirmed_at, registered_by_tenant_user_id, registered_at, retention_expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
	)
		.bind(
			id,
			tenant,
			"Recording",
			`tenants/${tenant}/source-media/${id}/original`,
			60,
			JSON.stringify(state),
			"2026-01-01T00:00:00.000Z",
			"user-a",
			"2026-01-01T00:00:00.000Z",
			"2026-02-01T00:00:00.000Z",
		)
		.run();

describe("D1StaleProcessingRepository", () => {
	it("returns only processing media whose last queued step is before the cutoff", async () => {
		await insertMedia("stale-a", "tenant-a", {
			kind: "processing",
			queuedAt: "2026-03-01T10:00:00.000Z",
		});
		await insertMedia("fresh-a", "tenant-a", {
			kind: "processing",
			queuedAt: "2026-03-01T11:50:00.000Z",
		});
		await insertMedia("stale-b", "tenant-b", {
			kind: "processing",
			queuedAt: "2026-03-01T09:00:00.000Z",
		});
		await insertMedia("failed-c", "tenant-a", {
			kind: "failed",
			reason: "AI service failed.",
		});
		await insertMedia("unqueued-d", "tenant-a", { kind: "processing" });

		const repository = new D1StaleProcessingRepository(local.env.DB);
		const found = await repository.findStaleProcessing(
			"2026-03-01T11:30:00.000Z",
		);
		expect(found).toEqual([
			{ tenantId: "tenant-a", sourceMediaId: "stale-a" },
			{ tenantId: "tenant-b", sourceMediaId: "stale-b" },
		]);
	});
});
