import { describe, expect, it } from "vitest";
import type { StyleGuide } from "../../entity/styleGuide";
import type { StyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import {
	uploadReferenceVideoAudioChunk,
	uploadReferenceVideoFrame,
} from "./uploadReferenceVideoAudio";
import {
	actorWith,
	createClipFakes,
	grantFor,
	tenantId,
} from "../../../../tests/support/clipTestDoubles";

const wavBytes = (length = 64): Uint8Array => {
	const bytes = new Uint8Array(length);
	bytes.set(new TextEncoder().encode("RIFF"), 0);
	bytes.set(new TextEncoder().encode("WAVE"), 8);
	return bytes;
};

const pngBytes = (): Uint8Array =>
	new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const video: StyleGuideReferenceVideo = {
	id: "video-a",
	styleGuideId: "guide-a",
	fileKey: "style-guides/guide-a/videos/video-a.mp4",
	durationSeconds: 120,
	kind: "finished",
};

const guide: StyleGuide = {
	id: "guide-a",
	tenantId,
	name: "Guide",
	updatedAt: "2026-01-01T00:00:00.000Z",
	createdByTenantUserId: "user-a",
};

const editor = () =>
	actorWith([grantFor("style_guide", ["view", "edit"])], "user-a");

const setup = () => {
	const fakes = createClipFakes();
	const styleGuides: Pick<
		StyleGuideRepository,
		"findById" | "findReferenceVideo"
	> = {
		findById: async (tenant: string, id: string) =>
			tenant === tenantId && id === guide.id ? guide : undefined,
		findReferenceVideo: async (styleGuideId: string, id: string) =>
			styleGuideId === guide.id && id === video.id ? video : undefined,
	} as unknown as Pick<StyleGuideRepository, "findById" | "findReferenceVideo">;
	return { fakes, styleGuides };
};

describe("uploadReferenceVideoAudioChunk", () => {
	it("stores a chunk under the reference video's derived prefix", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: editor(),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				chunkIndex: 0,
				startMs: 0,
				durationMs: 60_000,
				bytes: wavBytes(),
			},
		);
		expect(result).toEqual({ ok: true, value: { chunkIndex: 0 } });
		expect(
			[...fakes.state.files.keys()].some((key) =>
				key.startsWith(`${video.fileKey}.derived/audio/`),
			),
		).toBe(true);
	});

	it("refuses a chunk longer than 60 seconds", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: editor(),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				chunkIndex: 0,
				startMs: 0,
				durationMs: 60_001,
				bytes: wavBytes(),
			},
		);
		expect(result.ok).toBe(false);
		expect(fakes.state.files.size).toBe(0);
	});

	it("refuses an actor without style guide edit permission", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: actorWith([grantFor("style_guide", ["view"])], "user-b"),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				chunkIndex: 0,
				startMs: 0,
				durationMs: 60_000,
				bytes: wavBytes(),
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
		expect(fakes.state.files.size).toBe(0);
	});

	it("reports not_found for a guide that another tenant owns", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: editor(),
				tenantId: "tenant-b",
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				chunkIndex: 0,
				startMs: 0,
				durationMs: 60_000,
				bytes: wavBytes(),
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});

describe("uploadReferenceVideoFrame", () => {
	it("stores a frame under the reference video's derived prefix", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoFrame(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				frames: fakes.frames,
			},
			{
				actor: editor(),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				atSeconds: 3,
				bytes: pngBytes(),
			},
		);
		expect(result).toEqual({ ok: true, value: { atSeconds: 3 } });
		expect(
			[...fakes.state.files.keys()].some((key) =>
				key.startsWith(`${video.fileKey}.derived/frames/`),
			),
		).toBe(true);
	});

	it("refuses a frame from an actor without style guide edit permission", async () => {
		const { fakes, styleGuides } = setup();
		const result = await uploadReferenceVideoFrame(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				frames: fakes.frames,
			},
			{
				actor: actorWith([], "user-b"),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				atSeconds: 3,
				bytes: pngBytes(),
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});

describe("reference video uploads follow the organizations of the guide's registrant", () => {
	const organizationActor = (tenantUserId: string) =>
		actorWith(
			[
				{
					...grantFor("style_guide", ["view", "edit"], "organization"),
					roleOrganizationIds: ["org-a"],
				},
			],
			tenantUserId,
		);
	const setupWithRegistrantOrganization = (organizationId: string) => {
		const { fakes, styleGuides } = setup();
		fakes.state.tenantUserOrganizations.push({
			id: "membership-a",
			tenantId,
			tenantUserId: "user-a",
			organizationId,
		});
		return { fakes, styleGuides };
	};

	it.each([
		{
			name: "allows an actor whose role holds the registrant's organization",
			registrantOrganizationId: "org-a",
			allowed: true,
		},
		{
			name: "refuses a guide whose registrant belongs to another organization",
			registrantOrganizationId: "org-b",
			allowed: false,
		},
	])("chunk upload: $name", async ({ registrantOrganizationId, allowed }) => {
		const { fakes, styleGuides } = setupWithRegistrantOrganization(
			registrantOrganizationId,
		);
		const result = await uploadReferenceVideoAudioChunk(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				audioChunks: fakes.audioChunks,
			},
			{
				actor: organizationActor("user-b"),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				chunkIndex: 0,
				startMs: 0,
				durationMs: 60_000,
				bytes: wavBytes(),
			},
		);
		expect(result.ok).toBe(allowed);
		expect(fakes.state.files.size > 0).toBe(allowed);
	});

	it.each([
		{
			name: "allows an actor whose role holds the registrant's organization",
			registrantOrganizationId: "org-a",
			allowed: true,
		},
		{
			name: "refuses a guide whose registrant belongs to another organization",
			registrantOrganizationId: "org-b",
			allowed: false,
		},
	])("frame upload: $name", async ({ registrantOrganizationId, allowed }) => {
		const { fakes, styleGuides } = setupWithRegistrantOrganization(
			registrantOrganizationId,
		);
		const result = await uploadReferenceVideoFrame(
			{
				styleGuides,
				tenantUserOrganizations: fakes.tenantUserOrganizations,
				files: fakes.files,
				frames: fakes.frames,
			},
			{
				actor: organizationActor("user-b"),
				tenantId,
				styleGuideId: guide.id,
				referenceVideoId: video.id,
				atSeconds: 3,
				bytes: pngBytes(),
			},
		);
		expect(result.ok).toBe(allowed);
		expect(fakes.state.files.size > 0).toBe(allowed);
	});
});
