import { describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { D1StyleGuideRepository } from "./D1StyleGuideRepository";

describe("D1StyleGuideRepository", () => {
	it("round-trips guides, rules, and reference videos with tenant and guide scoping", async () => {
		const { env, dispose } = await getPlatformProxy({
			persist: false,
			remoteBindings: false,
		});
		try {
			const repository = new D1StyleGuideRepository(env.DB);
			const guide = {
				id: "guide-a",
				tenantId: "tenant-a",
				name: "Example Guide",
				updatedAt: "2026-01-01T00:00:00Z",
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
		} finally {
			await dispose();
		}
	});
});
