import { describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import { D1StyleGuideRepository } from "./D1StyleGuideRepository";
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
	for (const statement of migration
		.split(";")
		.map((value) => value.trim())
		.filter(Boolean))
		await db.prepare(statement).run();
};

const applyFileNameColumn = async (db: D1Database) => {
	await db
		.prepare("ALTER TABLE style_guide_reference_videos ADD COLUMN file_name TEXT")
		.run();
};

describe("D1StyleGuideRepository", () => {
	it.each([
		{ name: "a chosen file name", fileName: "reference-example.mp4" },
		{ name: "an unknown legacy file name", fileName: null },
	])("round-trips $name", async ({ fileName }) => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyMigration(env.DB);
			await applyFileNameColumn(env.DB);
			const repository = new D1StyleGuideRepository(env.DB);
			const guide = {
				id: "guide-a",
				tenantId: "tenant-a",
				name: "Example Guide",
				updatedAt: "2026-01-01T00:00:00Z",
				createdByTenantUserId: "user-a",
			};
			const video = {
				id: "video-a",
				styleGuideId: "guide-a",
				fileKey: "tenants/tenant-a/reference-videos/video-a",
				durationSeconds: 30,
				kind: "finished" as const,
				fileName,
			} as Parameters<typeof repository.saveReferenceVideo>[0];
			await repository.save(guide);
			await repository.saveReferenceVideo(video);
			expect(await repository.findReferenceVideos("guide-a")).toEqual([video]);
			expect(await repository.findReferenceVideo("guide-a", "video-a")).toEqual(
				video,
			);
		} finally {
			await dispose();
		}
	});

	it("round-trips guides, rules, and reference videos with tenant and guide scoping", async () => {
		const { env: rawEnv, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		const env = toEnv(rawEnv);
		try {
			await applyMigration(env.DB);
			const repository = new D1StyleGuideRepository(env.DB);
			const guide = {
				id: "guide-a",
				tenantId: "tenant-a",
				name: "Example Guide",
				updatedAt: "2026-01-01T00:00:00Z",
				createdByTenantUserId: "user-a",
			};
			const rule = {
				id: "rule-a",
				styleGuideId: "guide-a",
				status: "draft" as const,
				value: { itemCode: "duration" as const, targetSeconds: 30 },
			};
			const video = {
				id: "video-a",
				styleGuideId: "guide-a",
				fileKey: "tenants/tenant-a/reference-videos/video-a",
				durationSeconds: 30,
				kind: "finished" as const,
			};
			await repository.save(guide);
			await repository.saveRule(rule);
			await repository.saveReferenceVideo(video);
			expect(await repository.findById("tenant-a", "guide-a")).toEqual(guide);
			expect(await repository.findById("tenant-b", "guide-a")).toBeNull();
			expect(await repository.findRules("guide-a")).toEqual([rule]);
			expect(await repository.findReferenceVideos("guide-a")).toEqual([video]);
			expect(await repository.findReferenceVideo("guide-a", "video-a")).toEqual(
				video,
			);
			expect(await repository.findAll("tenant-a")).toEqual([guide]);
			expect(await repository.findAll("tenant-b")).toEqual([]);
		} finally {
			await dispose();
		}
	});
});
