import { describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { R2FileStorage } from "./R2FileStorage";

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
				new Uint8Array([1, 2]),
				new Uint8Array([3, 4]),
				new Uint8Array([5, 6]),
			];
			const uploadedParts = [];
			for (const [index, bytes] of parts.entries())
				uploadedParts.push({
					partNumber: index + 1,
					etag: await storage.uploadPart(key, uploadId, index + 1, bytes),
				});
			await storage.completeMultipartUpload(key, uploadId, uploadedParts);
			expect(Array.from((await storage.get(key)) ?? [])).toEqual([
				1, 2, 3, 4, 5, 6,
			]);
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
