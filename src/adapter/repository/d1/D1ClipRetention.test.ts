import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { R2FileStorage } from "../../external/r2/R2FileStorage";
import { deleteExpiredSourceMedia } from "../../../domain/usecase/clip/deleteExpiredSourceMedia";
import { D1SourceMediaAudioChunkRepository } from "./D1SourceMediaAudioChunkRepository";
import { D1SourceMediaDataRepository } from "./D1SourceMediaDataRepository";
import { D1SourceMediaRepository } from "./D1SourceMediaRepository";
import { openLocalEnv } from "./testDatabase";

type Local = Awaited<ReturnType<typeof openLocalEnv>>;
let local: Local;

beforeAll(async () => {
	local = await openLocalEnv();
});

afterAll(async () => {
	await local.dispose();
});

const media = (id: string, retentionExpiresAt: string) => ({
	id,
	tenantId: "tenant-a",
	name: `Media ${id}`,
	fileKey: `tenants/tenant-a/source-media/${id}/original`,
	durationSeconds: 300,
	processingState: { kind: "completed" as const },
	rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00.000Z",
	retentionExpiresAt,
});

describe("retention deletion against real D1 and R2", () => {
	it("removes an expired media from R2 and D1 and keeps an unexpired one", async () => {
		const sourceMedia = new D1SourceMediaRepository(local.env.DB);
		const audioChunks = new D1SourceMediaAudioChunkRepository(local.env.DB);
		const files = new R2FileStorage(local.env.MEDIA);
		const expired = media("expired-a", "2026-02-01T00:00:00.000Z");
		const kept = media("kept-a", "2026-03-01T00:00:00.000Z");
		for (const item of [expired, kept]) {
			await sourceMedia.save(item);
			await files.put(item.fileKey, new TextEncoder().encode(item.id));
			await files.put(
				`tenants/tenant-a/source-media/${item.id}/audio/0.wav`,
				new TextEncoder().encode("audio"),
			);
			await audioChunks.save({
				tenantId: "tenant-a",
				sourceMediaId: item.id,
				chunkIndex: 0,
				fileKey: `tenants/tenant-a/source-media/${item.id}/audio/0.wav`,
				startMs: 0,
				durationMs: 300_000,
				status: { kind: "completed" },
			});
		}

		const result = await deleteExpiredSourceMedia(
			{
				sourceMedia,
				mediaData: new D1SourceMediaDataRepository(local.env.DB),
				files,
			},
			{ now: "2026-02-15T00:00:00.000Z" },
		);

		expect(result).toEqual({
			ok: true,
			value: { deletedSourceMediaIds: ["expired-a"] },
		});
		expect(await sourceMedia.findById("tenant-a", "expired-a")).toBeNull();
		expect(await files.get(expired.fileKey)).toBeNull();
		expect(
			await files.get(`tenants/tenant-a/source-media/expired-a/audio/0.wav`),
		).toBeNull();
		expect(await audioChunks.findAll("tenant-a", "expired-a")).toEqual([]);
		expect(await sourceMedia.findById("tenant-a", "kept-a")).not.toBeNull();
		expect(await files.get(kept.fileKey)).not.toBeNull();
		expect(await audioChunks.findAll("tenant-a", "kept-a")).toHaveLength(1);
	});

	it("deletes an export holding candidates of an expired and a retained media with its file, and keeps the retained media", async () => {
		const db = local.env.DB;
		const sourceMedia = new D1SourceMediaRepository(db);
		const files = new R2FileStorage(local.env.MEDIA);
		const expiredMedia = media("mixed-expired", "2026-02-01T00:00:00.000Z");
		const keptMedia = media("mixed-kept", "2026-03-01T00:00:00.000Z");
		for (const item of [expiredMedia, keptMedia]) {
			await sourceMedia.save(item);
			await files.put(item.fileKey, new TextEncoder().encode(item.id));
		}
		const exportFileKey = "tenants/tenant-a/exports/mixed-export.srt";
		await db.batch([
			db
				.prepare(
					"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, 0, 10, 'Expired clip', 'Reason', 'adopted')",
				)
				.bind("mixed-candidate-expired", "tenant-a", "mixed-expired"),
			db
				.prepare(
					"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, 0, 10, 'Kept clip', 'Reason', 'adopted')",
				)
				.bind("mixed-candidate-kept", "tenant-a", "mixed-kept"),
			db
				.prepare(
					"INSERT INTO clip_export_jobs (id, tenant_id, source_media_id, clip_candidate_ids_json, format, status_json, file_key) VALUES (?, ?, ?, ?, 'srt', ?, ?)",
				)
				.bind(
					"mixed-export",
					"tenant-a",
					"mixed-expired",
					JSON.stringify(["mixed-candidate-expired", "mixed-candidate-kept"]),
					JSON.stringify({ kind: "completed" }),
					exportFileKey,
				),
		]);
		await files.put(exportFileKey, new TextEncoder().encode("1\n"));

		const result = await deleteExpiredSourceMedia(
			{
				sourceMedia,
				mediaData: new D1SourceMediaDataRepository(db),
				files,
			},
			{ now: "2026-02-15T00:00:00.000Z" },
		);

		expect(result).toEqual({
			ok: true,
			value: { deletedSourceMediaIds: ["mixed-expired"] },
		});
		expect(
			await db
				.prepare(
					"SELECT id FROM clip_export_jobs WHERE tenant_id = ? AND id = ?",
				)
				.bind("tenant-a", "mixed-export")
				.first(),
		).toBeNull();
		expect(await files.get(exportFileKey)).toBeNull();
		expect(await files.get(expiredMedia.fileKey)).toBeNull();
		expect(await sourceMedia.findById("tenant-a", "mixed-kept")).not.toBeNull();
		expect(await files.get(keptMedia.fileKey)).not.toBeNull();
		expect(
			await db
				.prepare(
					"SELECT id FROM clip_candidates WHERE tenant_id = ? AND id = ?",
				)
				.bind("tenant-a", "mixed-candidate-kept")
				.first(),
		).not.toBeNull();
	});

	it("deletes the clip check runs of the deleted media's candidates", async () => {
		const db = local.env.DB;
		await db
			.prepare(
				"INSERT INTO clip_candidates (id, tenant_id, source_media_id, start_seconds, end_seconds, title, reason, status) VALUES (?, ?, ?, 0, 10, 'Title', 'Reason', 'proposed')",
			)
			.bind("check-candidate-a", "tenant-a", "check-media-a")
			.run();
		await db
			.prepare(
				"INSERT INTO clip_check_runs (clip_candidate_id, tenant_id, style_guide_id, style_guide_name) VALUES (?, ?, ?, ?)",
			)
			.bind("check-candidate-a", "tenant-a", "guide-a", "Guide")
			.run();
		await new D1SourceMediaDataRepository(db).deleteStoredRows(
			"tenant-a",
			"check-media-a",
		);
		const remaining = await db
			.prepare(
				"SELECT COUNT(*) AS count FROM clip_check_runs WHERE clip_candidate_id = ?",
			)
			.bind("check-candidate-a")
			.first<{ count: number }>();
		expect(remaining?.count).toBe(0);
	});
});
