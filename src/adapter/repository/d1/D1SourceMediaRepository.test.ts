import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import { D1SourceMediaRepository } from "./D1SourceMediaRepository";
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

const applyMigration = async (db: D1Database) => {
	const migration = readFileSync(
		new URL(
			"../../../../migrations/0003_style_guides_and_source_media.sql",
			import.meta.url,
		),
		"utf8",
	);
	// One batch: each D1 round trip is slow on a loaded host.
	await db.batch(
		migration
			.split(";")
			.map((value) => value.trim())
			.filter(Boolean)
			.map((statement) => db.prepare(statement)),
	);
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

describe("D1SourceMediaRepository", () => {
	it("decodes a failed row written before failure reason codes as unknown", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyMigration(env.DB);
			await env.DB.prepare(
				"INSERT INTO source_media (id, tenant_id, name, file_key, duration_seconds, processing_state_json, rights_confirmed_at, registered_by_tenant_user_id, registered_at, retention_expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			)
				.bind(
					"media-old-failure",
					"tenant-a",
					"Old failure",
					"source/old-failure",
					60,
					JSON.stringify({ kind: "failed", reason: "old English reason" }),
					"2026-01-01T00:00:00Z",
					"user-a",
					"2026-01-01T00:00:00Z",
					"2026-02-01T00:00:00Z",
				)
				.run();
			const media = await new D1SourceMediaRepository(env.DB).findById(
				"tenant-a",
				"media-old-failure",
			);
			expect(media?.processingState).toEqual({
				kind: "failed",
				reason: "old English reason",
				reasonCode: "unknown",
			});
		} finally {
			await dispose();
		}
	});

	it("round-trips media, upload sessions, expiry queries, and deletion", async () => {
		if (platform === undefined) throw new Error("Platform was not started");
		const env = toEnv(platform.env as Record<string, unknown>);
		await applyMigration(env.DB);
		const repository = new D1SourceMediaRepository(env.DB);
		const media = {
			id: "media-a",
			tenantId: "tenant-a",
			name: "Example Recording",
			fileKey: "tenants/tenant-a/source-media/media-a",
			durationSeconds: 30,
			processingState: { kind: "waiting" as const },
			rightsConfirmedAt: "2026-01-01T00:00:00Z",
			registeredByTenantUserId: "user-a",
			registeredAt: "2026-01-01T00:00:00Z",
			retentionExpiresAt: "2026-02-01T00:00:00.000Z",
		};
		await repository.save(media);
		await repository.saveUploadSession("tenant-a", "media-a", {
			storageUploadId: "upload-a",
			uploadedParts: [{ partNumber: 1, etag: "etag-1", sizeBytes: 1 }],
		});
		expect(await repository.findById("tenant-a", "media-a")).toEqual(media);
		expect(await repository.findById("tenant-b", "media-a")).toBeNull();
		expect(await repository.findAll("tenant-a")).toEqual([media]);
		expect(await repository.findUploadSession("tenant-a", "media-a")).toEqual({
			storageUploadId: "upload-a",
			uploadedParts: [{ partNumber: 1, etag: "etag-1", sizeBytes: 1 }],
		});
		expect(
			(await repository.findExpired("2026-02-01T00:00:00Z")).map(
				(item) => item.id,
			),
		).toEqual(["media-a"]);
		await repository.deleteUploadSession("tenant-a", "media-a");
		expect(
			await repository.findUploadSession("tenant-a", "media-a"),
		).toBeNull();
		await repository.delete("media-a");
		expect(await repository.findById("tenant-a", "media-a")).toBeNull();
	});

	it("reads a session stored before part sizes were kept as full-size parts", async () => {
		if (platform === undefined) throw new Error("Platform was not started");
		const env = toEnv(platform.env as Record<string, unknown>);
		const tables = await env.DB.prepare(
			"SELECT name FROM sqlite_master WHERE name = 'source_media_upload_sessions'",
		).first();
		if (tables === null) await applyMigration(env.DB);
		await env.DB.prepare(
			"INSERT INTO source_media_upload_sessions VALUES (?,?,?,?)",
		)
			.bind(
				"tenant-legacy",
				"media-legacy",
				"upload-legacy",
				JSON.stringify([{ partNumber: 1, etag: "etag-1" }]),
			)
			.run();
		const repository = new D1SourceMediaRepository(env.DB);
		expect(
			await repository.findUploadSession("tenant-legacy", "media-legacy"),
		).toEqual({
			storageUploadId: "upload-legacy",
			uploadedParts: [
				{ partNumber: 1, etag: "etag-1", sizeBytes: 8 * 1024 * 1024 },
			],
		});
	}, 120_000);
});
