import { describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { R2FileStorage } from "./R2FileStorage";

vi.setConfig({ testTimeout: 120_000 });

describe("R2FileStorage", () => {
	it("uploads three multipart parts and reads the exact bytes", async () => {
		const { env, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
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
	it("aborts a multipart upload without leaving an object", async () => {
		const { env, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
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
});
