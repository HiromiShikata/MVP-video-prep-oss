import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { emptyLocalEnv } from "../../repository/d1/testDatabase";
import { R2FileStorage } from "./R2FileStorage";
import type { Env } from "../../../worker/env";

vi.setConfig({ testTimeout: 120_000 });

type Platform = Awaited<ReturnType<typeof getPlatformProxy>>;
let platform: Platform | undefined;

beforeAll(async () => {
	platform = await getPlatformProxy({
		persist: false,
		remoteBindings: false,
	});
});

afterAll(async () => {
	await platform?.dispose();
});

const platformEnv = async () => {
	if (platform === undefined) throw new Error("Platform was not started");
	const bindings = platform.env as Record<string, unknown>;
	await emptyLocalEnv(bindings);
	return { env: bindings, dispose: async () => undefined };
};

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

describe("R2FileStorage", () => {
	it("uploads three multipart parts and reads the exact bytes", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			const storage = new R2FileStorage(env.MEDIA);
			const key = "tenants/tenant-a/source-media/media-a";
			const uploadId = await storage.createMultipartUpload(key);
			const parts = [
				new Uint8Array(5 * 1024 * 1024).fill(1),
				new Uint8Array(5 * 1024 * 1024).fill(2),
				new Uint8Array([3, 4]),
			];
			const uploadedParts = [];
			for (const [index, bytes] of parts.entries())
				uploadedParts.push({
					partNumber: index + 1,
					etag: await storage.uploadPart(key, uploadId, index + 1, bytes),
				});
			await storage.completeMultipartUpload(key, uploadId, uploadedParts);
			const stored = await storage.get(key);
			expect(stored).not.toBeNull();
			expect(Array.from(stored ?? [])).toEqual(
				Array.from(parts.flatMap((part) => Array.from(part))),
			);
		} finally {
			await dispose();
		}
	});
	it("uploads multipart parts and reads back the exact bytes", async () => {
		const { env: rawEnv } = await platformEnv();
		const storage = new R2FileStorage(toEnv(rawEnv).MEDIA);
		const key = "tenants/tenant-a/source-media/media-a";
		// R2 requires every part but the last to be at least 5 MiB; a 2-byte tail keeps the test cheap.
		const parts = [
			new Uint8Array(5 * 1024 * 1024).fill(1),
			new Uint8Array([3, 4]),
		];
		const uploadId = await storage.createMultipartUpload(key);
		const uploadedParts = [];
		for (const [index, bytes] of parts.entries()) {
			uploadedParts.push({
				partNumber: index + 1,
				etag: await storage.uploadPart(key, uploadId, index + 1, bytes),
			});
		}
		await storage.completeMultipartUpload(key, uploadId, uploadedParts);
		const stored = await storage.get(key);
		expect(stored).not.toBeNull();
		const expected = Buffer.concat(parts.map((part) => Buffer.from(part)));
		expect(Buffer.from(stored ?? new Uint8Array()).equals(expected)).toBe(true);
	});

	it("aborts a multipart upload without leaving an object", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			const storage = new R2FileStorage(env.MEDIA);
			const key = "tenants/tenant-a/source-media/media-a";
			const uploadId = await storage.createMultipartUpload(key);
			await storage.abortMultipartUpload(key, uploadId);
			expect(await storage.get(key)).toBeNull();
		} finally {
			await dispose();
		}
	});
	it("heads an object and opens full and ranged streams without changing bytes", async () => {
		const { env: rawEnv, dispose } = await platformEnv();
		const env = toEnv(rawEnv);
		try {
			const storage = new R2FileStorage(env.MEDIA) as R2FileStorage & {
				head(fileKey: string): Promise<{ size: number } | null>;
				openStream(
					fileKey: string,
					range: { offset: number; length: number } | null,
				): Promise<ReadableStream<Uint8Array> | null>;
			};
			const key = "tenants/tenant-a/source-media/media-a";
			const bytes = new Uint8Array([0, 1, 2, 3, 4, 5, 6]);
			await storage.put(key, bytes);
			expect(await storage.head(key)).toEqual({ size: bytes.length });
			const full = await storage.openStream(key, null);
			expect(full).not.toBeNull();
			expect(
				Array.from(new Uint8Array(await new Response(full).arrayBuffer())),
			).toEqual(Array.from(bytes));
			const ranged = await storage.openStream(key, { offset: 2, length: 3 });
			expect(ranged).not.toBeNull();
			expect(
				Array.from(new Uint8Array(await new Response(ranged).arrayBuffer())),
			).toEqual([2, 3, 4]);
		} finally {
			await dispose();
		}
	});
});
