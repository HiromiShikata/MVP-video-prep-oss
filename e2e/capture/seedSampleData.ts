import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
	type APIRequestContext,
	type APIResponse,
	request,
} from "@playwright/test";
import {
	type CaptureContent,
	type CaptureUser,
	readCaptureContent,
} from "./captureContent";

// Seeds the content through the public API of the real local worker, so the
// capture shows every screen with content. The content comes from a directory
// given to the capture, or from neutral values when none is given. Media files
// only live in a temporary directory.

export const SUPER_ADMIN = {
	email: "superadmin@example.com",
	password: "e2e-super-admin-1",
};

// The password is a fixture for the local worker only and is never used
// outside it.
export const SAMPLE_OWNER_PASSWORD = "example-owner-pass-1";

export type CaptureMedia = {
	referenceClip: Buffer;
	referenceFileName: string;
	referenceSeconds: number;
	sourceVideo: Buffer;
	sourceSeconds: number;
	audioChunks: { startMs: number; durationMs: number; bytes: Buffer }[];
	frames: { atSeconds: number; bytes: Buffer }[];
};

export type SeededData = {
	tenantId: string;
	tenantName: string;
	ownerContext: APIRequestContext;
	superAdminContext: APIRequestContext;
	inviteToken: string;
	inviteeToken: string;
	roleIds: { editor: string; reviewer: string; owner: string };
	organizationIds: Record<string, string>;
	styleGuideId: string;
	referenceVideoId: string;
	sourceMediaId: string;
	clipCandidateIds: readonly string[];
	adoptedClipCandidateId: string;
};

const ffmpeg = "/usr/bin/ffmpeg";
const ffprobe = "/usr/bin/ffprobe";

const probeSeconds = (file: string): number =>
	Math.ceil(
		Number(
			execFileSync(
				ffprobe,
				[
					"-v",
					"error",
					"-show_entries",
					"format=duration",
					"-of",
					"csv=p=0",
					file,
				],
				{ encoding: "utf8", timeout: 60_000 },
			).trim(),
		),
	);

const runFfmpeg = (args: string[]) =>
	execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...args], {
		stdio: "ignore",
		timeout: 300_000,
	});

/**
 * The neutral media: a 20 second video with a tone, and a test frame. It is
 * made only when no content directory is given.
 */
const makeNeutralMedia = (dir: string): CaptureMedia => {
	const video = join(dir, "neutral.mp4");
	const audio = join(dir, "neutral.wav");
	const frame = join(dir, "neutral-frame.png");
	runFfmpeg([
		"-f",
		"lavfi",
		"-i",
		"testsrc=size=320x180:rate=10",
		"-f",
		"lavfi",
		"-i",
		"sine=frequency=440:sample_rate=48000",
		"-t",
		"20",
		"-deadline",
		"realtime",
		"-cpu-used",
		"8",
		"-c:v",
		"libvpx-vp9",
		"-b:v",
		"200k",
		"-c:a",
		"libopus",
		"-f",
		"mp4",
		video,
	]);
	runFfmpeg([
		"-f",
		"lavfi",
		"-i",
		"sine=frequency=440:sample_rate=16000",
		"-t",
		"20",
		"-ac",
		"1",
		audio,
	]);
	runFfmpeg([
		"-f",
		"lavfi",
		"-i",
		"testsrc=size=320x180:rate=1",
		"-frames:v",
		"1",
		frame,
	]);
	const bytes = readFileSync(video);
	return {
		referenceClip: bytes,
		referenceFileName: "neutral.mp4",
		referenceSeconds: 20,
		sourceVideo: bytes,
		sourceSeconds: 20,
		audioChunks: [
			{ startMs: 0, durationMs: 20_000, bytes: readFileSync(audio) },
		],
		frames: [{ atSeconds: 0, bytes: readFileSync(frame) }],
	};
};

/** The media of the content: the cut reference clip, the video, its audio and frames. */
const makeContentMedia = (
	content: CaptureContent,
	dir: string,
): CaptureMedia => {
	const sourceSeconds = probeSeconds(content.sourceVideoPath);
	const audioFile = join(dir, "source-audio.wav");
	runFfmpeg([
		"-i",
		content.sourceVideoPath,
		"-vn",
		"-ac",
		"1",
		"-ar",
		"16000",
		audioFile,
	]);
	// The worker takes the audio in chunks of at most one minute.
	const audioSeconds = Number(
		execFileSync(
			ffprobe,
			[
				"-v",
				"error",
				"-show_entries",
				"format=duration",
				"-of",
				"csv=p=0",
				audioFile,
			],
			{ encoding: "utf8", timeout: 60_000 },
		).trim(),
	);
	const audioChunks: CaptureMedia["audioChunks"] = [];
	for (let startMs = 0; startMs < audioSeconds * 1000; startMs += 60_000) {
		const chunkFile = join(dir, `audio-${startMs}.wav`);
		const durationMs = Math.min(
			60_000,
			Math.round(audioSeconds * 1000 - startMs),
		);
		runFfmpeg([
			"-ss",
			String(startMs / 1000),
			"-t",
			String(durationMs / 1000),
			"-i",
			audioFile,
			"-c",
			"copy",
			chunkFile,
		]);
		audioChunks.push({ startMs, durationMs, bytes: readFileSync(chunkFile) });
	}
	const frames = [0, 30, 60, 90, 120, 150]
		.filter((atSeconds) => atSeconds < sourceSeconds)
		.map((atSeconds) => {
			const file = join(dir, `frame-${atSeconds}.png`);
			runFfmpeg([
				"-ss",
				String(atSeconds),
				"-i",
				content.sourceVideoPath,
				"-frames:v",
				"1",
				"-vf",
				"scale=640:-2",
				file,
			]);
			return { atSeconds, bytes: readFileSync(file) };
		});
	return {
		referenceClip: readFileSync(content.referenceClipPath),
		referenceFileName: basename(content.referenceClipPath),
		referenceSeconds: probeSeconds(content.referenceClipPath),
		sourceVideo: readFileSync(content.sourceVideoPath),
		sourceSeconds,
		audioChunks,
		frames,
	};
};

/** The neutral content, used when the capture gets no content directory. */
const neutralContent = (dir: string): CaptureContent => ({
	tenantName: "Example Tenant",
	owner: {
		email: "owner@example.com",
		name: "Example Owner",
		displayLanguage: "en",
	},
	organizationNames: [
		"Example Head Office",
		"Example Editing Team",
		"Example Sales Team",
	],
	roles: [
		{
			name: "Example Editor",
			organizationNames: ["Example Editing Team"],
			permissions: [
				{
					permissionCode: "style_guide",
					operations: ["view"],
					visibleScope: "tenant",
				},
				{
					permissionCode: "media",
					operations: ["view", "register"],
					visibleScope: "tenant",
				},
				{
					permissionCode: "clip_subtitle",
					operations: ["view", "edit", "check"],
					visibleScope: "organization",
				},
				{
					permissionCode: "export",
					operations: ["view", "execute"],
					visibleScope: "organization",
				},
			],
		},
		{
			name: "Example Reviewer",
			organizationNames: ["Example Head Office"],
			permissions: [
				{
					permissionCode: "style_guide",
					operations: ["view"],
					visibleScope: "tenant",
				},
				{
					permissionCode: "media",
					operations: ["view"],
					visibleScope: "tenant",
				},
				{
					permissionCode: "clip_subtitle",
					operations: ["view", "check"],
					visibleScope: "tenant",
				},
				{
					permissionCode: "export",
					operations: ["view"],
					visibleScope: "tenant",
				},
			],
		},
	],
	users: [
		{
			email: "example.editor@example.com",
			name: "Example Editor",
			displayLanguage: "en",
			organizationName: "Example Editing Team",
			roleName: "Example Editor",
		},
		{
			email: "example.reviewer@example.com",
			name: "Example Reviewer",
			displayLanguage: "en",
			organizationName: "Example Head Office",
			roleName: "Example Editor",
		},
		{
			email: "example.sales@example.com",
			name: "Example Sales Lead",
			displayLanguage: "en",
			organizationName: "Example Sales Team",
			roleName: "Example Editor",
		},
		{
			email: "sample.taro@example.com",
			name: "サンプル 太郎",
			displayLanguage: "ja",
			organizationName: "Example Editing Team",
			roleName: "Example Editor",
		},
		{
			email: "sample.hanako@example.com",
			name: "サンプル 花子",
			displayLanguage: "ja",
			organizationName: "Example Head Office",
			roleName: "Example Editor",
		},
	],
	invitation: {
		email: "example.invitee@example.com",
		name: "Example Invitee",
		displayLanguage: "en",
		organizationName: "Example Head Office",
		roleName: "Example Reviewer",
	},
	sourceMediaName: "Example recording",
	styleGuideName: "Example Style Guide",
	rules: [
		{ itemCode: "duration", targetSeconds: 30 },
		{ itemCode: "subtitle_position", position: "bottom" },
		{ itemCode: "subtitle_chars_per_line", maxCharsPerLine: 16 },
	],
	referenceClipPath: join(dir, "neutral.mp4"),
	sourceVideoPath: join(dir, "neutral.mp4"),
	transcript: [
		{ startSeconds: 0, endSeconds: 4, text: "Example line one" },
		{ startSeconds: 4, endSeconds: 9, text: "Example line two" },
		{ startSeconds: 9, endSeconds: 15, text: "Example line three" },
	],
	candidates: [
		{
			startSeconds: 2,
			endSeconds: 12,
			title: "Example clip",
			reason: "Example reason",
			decision: "adopt",
		},
		{
			startSeconds: 4,
			endSeconds: 14,
			title: "Example clip two",
			reason: "Example reason two",
			decision: "wait",
		},
		{
			startSeconds: 6,
			endSeconds: 16,
			title: "Example clip three",
			reason: "Example reason three",
			decision: "wait",
		},
	],
	subtitles: [
		{ startMs: 0, endMs: 4000, text: "Example subtitle line one" },
		{ startMs: 4000, endMs: 8000, text: "例の字幕 二行目" },
		{ startMs: 8000, endMs: 10000, text: "Example line three" },
	],
	exportFormats: ["srt"],
});

/**
 * Loads the content for the capture: the directory's content when it is
 * given, the neutral content with a generated video otherwise.
 */
export const loadCaptureContent = (
	contentDirectory: string | undefined,
): { content: CaptureContent; media: CaptureMedia } => {
	const dir = mkdtempSync(join(tmpdir(), "stylecut-capture-media-"));
	if (contentDirectory === undefined) {
		const media = makeNeutralMedia(dir);
		return { content: neutralContent(dir), media };
	}
	const content = readCaptureContent(contentDirectory);
	return { content, media: makeContentMedia(content, dir) };
};

const check = async (response: APIResponse, step: string) => {
	if (!response.ok()) {
		throw new Error(
			`Seeding step "${step}" failed with ${response.status()}: ${await response.text()}`,
		);
	}
	return response;
};

const jsonOf = async <T>(response: APIResponse, step: string): Promise<T> =>
	(await check(response, step)).json() as Promise<T>;

const poll = async <T>(
	read: () => Promise<T>,
	done: (value: T) => boolean,
	step: string,
	timeoutMs: number,
): Promise<T> => {
	const started = Date.now();
	for (;;) {
		const value = await read();
		if (done(value)) {
			return value;
		}
		if (Date.now() - started > timeoutMs) {
			throw new Error(`Seeding step "${step}" did not finish in time`);
		}
		await new Promise((resolve) => setTimeout(resolve, 2_000));
	}
};

const uploadFile = async (
	api: APIRequestContext,
	base: string,
	bytes: Buffer,
	step: string,
) => {
	await check(await api.post(`${base}/upload-parts`, { data: {} }), step);
	await check(
		await api.put(`${base}/upload-parts/1`, {
			headers: { "content-type": "application/octet-stream" },
			data: bytes,
		}),
		step,
	);
	await check(
		await api.post(`${base}/upload-parts/complete`, { data: {} }),
		step,
	);
};

const csvOf = (users: CaptureUser[]): string =>
	[
		"email,name,organizationName",
		...users.map(
			(user) => `${user.email},${user.name},${user.organizationName}`,
		),
	].join("\n");

const acceptOwner = async (
	baseURL: string,
	inviteToken: string,
	name: string,
	displayLanguage: "ja" | "en",
): Promise<APIRequestContext> => {
	const ownerContext = await request.newContext({
		baseURL,
		extraHTTPHeaders: { origin: baseURL },
	});
	await jsonOf(
		await ownerContext.post("/api/invitation-acceptances", {
			data: {
				token: inviteToken,
				name,
				password: SAMPLE_OWNER_PASSWORD,
				displayLanguage,
			},
		}),
		"accept owner invitation",
	);
	return ownerContext;
};

const signInSuperAdmin = async (
	baseURL: string,
): Promise<APIRequestContext> => {
	const superAdminContext = await request.newContext({
		baseURL,
		extraHTTPHeaders: { origin: baseURL },
	});
	await jsonOf(
		await superAdminContext.post("/api/session", { data: SUPER_ADMIN }),
		"super admin sign in",
	);
	return superAdminContext;
};

const tokenOf = (acceptUrl: string): string => {
	const token = new URL(acceptUrl).searchParams.get("token");
	if (token === null) {
		throw new Error("The response returned no invitation token");
	}
	return token;
};

/**
 * Creates a tenant with no data, whose owner has accepted the invitation. The
 * list screens of this tenant are captured once in their empty state.
 */
export const seedEmptyTenant = async (
	baseURL: string,
): Promise<{ tenantId: string; ownerContext: APIRequestContext }> => {
	const superAdminContext = await signInSuperAdmin(baseURL);
	const tenant = await jsonOf<{
		tenant: { id: string };
		ownerInvitation: { acceptUrl: string };
	}>(
		await superAdminContext.post("/api/tenants", {
			data: {
				name: "空のテナント",
				sourceMediaRetentionDays: 30,
				ownerEmail: "blank.owner@tenant.test",
			},
		}),
		"create empty tenant",
	);
	const ownerContext = await acceptOwner(
		baseURL,
		tokenOf(tenant.ownerInvitation.acceptUrl),
		"Blank Owner",
		"en",
	);
	return { tenantId: tenant.tenant.id, ownerContext };
};

/**
 * Creates one tenant as the SuperAdmin, accepts the Owner invitation, and
 * fills the tenant with the content: users, organizations, roles, a style
 * guide, a reference video, one source media with its transcript, clip
 * candidates, subtitles, and exports. Returns the ids the capture uses.
 */
export const seedSampleData = async (
	baseURL: string,
	content: CaptureContent,
	media: CaptureMedia,
): Promise<SeededData> => {
	const superAdminContext = await signInSuperAdmin(baseURL);
	const tenant = await jsonOf<{
		tenant: { id: string };
		ownerInvitation: { acceptUrl: string };
	}>(
		await superAdminContext.post("/api/tenants", {
			data: {
				name: content.tenantName,
				sourceMediaRetentionDays: 30,
				ownerEmail: content.owner.email,
			},
		}),
		"create tenant",
	);
	const tenantId = tenant.tenant.id;
	const inviteToken = tokenOf(tenant.ownerInvitation.acceptUrl);
	const ownerContext = await acceptOwner(
		baseURL,
		inviteToken,
		content.owner.name,
		content.owner.displayLanguage,
	);

	const tenantPath = `/api/tenants/${tenantId}`;
	const organizationIds: Record<string, string> = {};
	for (const name of content.organizationNames) {
		organizationIds[name] = (
			await jsonOf<{ organization: { id: string } }>(
				await ownerContext.post(`${tenantPath}/organizations`, {
					data: { name },
				}),
				`create organization ${name}`,
			)
		).organization.id;
	}
	const roleIdByName: Record<string, string> = {};
	for (const role of content.roles) {
		roleIdByName[role.name] = (
			await jsonOf<{ role: { id: string } }>(
				await ownerContext.post(`${tenantPath}/roles`, {
					data: {
						name: role.name,
						organizationIds: role.organizationNames.map(
							(name) => organizationIds[name] ?? "",
						),
						permissions: role.permissions,
					},
				}),
				`create role ${role.name}`,
			)
		).role.id;
	}
	const roles = await jsonOf<{ items: { id: string; kind: string }[] }>(
		await ownerContext.get(`${tenantPath}/roles`),
		"list roles",
	);
	const ownerRoleId =
		roles.items.find((item) => item.kind === "owner")?.id ?? "";

	const invitation = content.invitation;
	const invitee = await jsonOf<{ invitation: { acceptUrl: string } }>(
		await ownerContext.post(`${tenantPath}/invitations`, {
			data: {
				email: invitation.email,
				roleId: roleIdByName[invitation.roleName],
				organizationIds: [organizationIds[invitation.organizationName]],
			},
		}),
		"invite a user",
	);
	const inviteeToken = tokenOf(invitee.invitation.acceptUrl);

	const usersByRole = new Map<string, CaptureUser[]>();
	for (const user of content.users) {
		usersByRole.set(user.roleName, [
			...(usersByRole.get(user.roleName) ?? []),
			user,
		]);
	}
	// An import makes an invitation for each row. Each imported user accepts
	// that invitation, so the users list shows every user of the content.
	const importedInvitations: { token: string; user: CaptureUser }[] = [];
	for (const [roleName, users] of usersByRole) {
		const imported = await jsonOf<{
			invitations: { email: string; acceptUrl: string }[];
		}>(
			await ownerContext.post(`${tenantPath}/user-imports`, {
				data: {
					kind: "users",
					roleId: roleIdByName[roleName],
					csv: csvOf(users),
				},
			}),
			`import users for ${roleName}`,
		);
		for (const invitation of imported.invitations) {
			const user = users.find(
				(candidate) =>
					candidate.email.toLowerCase() === invitation.email.toLowerCase(),
			);
			if (user === undefined) {
				throw new Error(
					`The import returned an unknown row ${invitation.email}`,
				);
			}
			importedInvitations.push({ token: tokenOf(invitation.acceptUrl), user });
		}
	}
	for (const { token, user } of importedInvitations) {
		const userContext = await request.newContext({
			baseURL,
			extraHTTPHeaders: { origin: baseURL },
		});
		await jsonOf(
			await userContext.post("/api/invitation-acceptances", {
				data: {
					token,
					name: user.name,
					password: SAMPLE_OWNER_PASSWORD,
					displayLanguage: user.displayLanguage,
				},
			}),
			"accept imported user invitation",
		);
	}

	const styleGuideId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(`${tenantPath}/style-guides`, {
				data: { name: content.styleGuideName },
			}),
			"create style guide",
		)
	).id;
	for (const value of content.rules) {
		await jsonOf(
			await ownerContext.post(
				`${tenantPath}/style-guides/${styleGuideId}/rules`,
				{ data: { status: "confirmed", value } },
			),
			"create style guide rule",
		);
	}

	const referenceVideoId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(
				`${tenantPath}/style-guides/${styleGuideId}/reference-videos`,
				{
					data: {
						durationSeconds: media.referenceSeconds,
						contentType: "video/mp4",
						fileName: media.referenceFileName,
					},
				},
			),
			"register reference video",
		)
	).id;
	await uploadFile(
		ownerContext,
		`${tenantPath}/style-guides/${styleGuideId}/reference-videos/${referenceVideoId}`,
		media.referenceClip,
		"upload reference video",
	);

	const sourceMediaId = (
		await jsonOf<{ id: string }>(
			await ownerContext.post(`${tenantPath}/source-media`, {
				data: {
					name: content.sourceMediaName,
					durationSeconds: media.sourceSeconds,
					contentType: "video/mp4",
					rightsConfirmed: true,
				},
			}),
			"register source media",
		)
	).id;
	const sourcePath = `${tenantPath}/source-media/${sourceMediaId}`;
	await uploadFile(
		ownerContext,
		sourcePath,
		media.sourceVideo,
		"upload source media",
	);
	for (const [index, chunk] of media.audioChunks.entries()) {
		await jsonOf(
			await ownerContext.post(
				`${sourcePath}/audio-chunks/${index}?startMs=${chunk.startMs}&durationMs=${chunk.durationMs}`,
				{
					headers: { "content-type": "application/octet-stream" },
					data: chunk.bytes,
				},
			),
			"upload audio",
		);
	}
	for (const frame of media.frames) {
		await jsonOf(
			await ownerContext.post(
				`${sourcePath}/frames?atSeconds=${frame.atSeconds}`,
				{
					headers: { "content-type": "image/png" },
					data: frame.bytes,
				},
			),
			"upload frame",
		);
	}

	await jsonOf(
		await ownerContext.post(`${sourcePath}/transcript`, { data: {} }),
		"start transcript",
	);
	await poll(
		() =>
			ownerContext
				.get(`${sourcePath}/transcript`)
				.then(
					(r) => r.json() as Promise<{ processingState: { kind: string } }>,
				),
		(value) => value.processingState.kind === "completed",
		"transcript",
		300_000,
	);

	await jsonOf(
		await ownerContext.post(`${sourcePath}/clip-candidates`, { data: {} }),
		"start clip candidates",
	);
	const candidates = await poll(
		() =>
			ownerContext.get(`${sourcePath}/clip-candidates`).then(
				(r) =>
					r.json() as Promise<{
						items: { id: string; title: string; status: string }[];
					}>,
			),
		(value) => value.items.length >= content.candidates.length,
		"clip candidates",
		300_000,
	);
	const idByTitle = (title: string): string => {
		const found = candidates.items.find((item) => item.title === title);
		if (found === undefined) {
			throw new Error(`The clip candidate "${title}" was not created`);
		}
		return found.id;
	};
	const clipCandidateIds = content.candidates.map((c) => idByTitle(c.title));
	for (const candidate of content.candidates) {
		if (candidate.decision === "wait") continue;
		await jsonOf(
			await ownerContext.patch(
				`${tenantPath}/clip-candidates/${idByTitle(candidate.title)}`,
				{ data: { action: candidate.decision } },
			),
			`${candidate.decision} clip candidate`,
		);
	}
	const adoptedClipCandidateId = idByTitle(
		content.candidates.find((c) => c.decision === "adopt")?.title ?? "",
	);

	await jsonOf(
		await ownerContext.post(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/subtitles`,
			{ data: {} },
		),
		"create subtitle draft",
	);
	await jsonOf(
		await ownerContext.put(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/subtitles`,
			{ data: { lines: content.subtitles } },
		),
		"save subtitles",
	);
	await jsonOf(
		await ownerContext.post(
			`${tenantPath}/clip-candidates/${adoptedClipCandidateId}/checks`,
			{ data: { styleGuideId } },
		),
		"run clip checks",
	);
	for (const format of content.exportFormats) {
		await jsonOf(
			await ownerContext.post(`${tenantPath}/exports`, {
				data: { format, clipCandidateIds: [adoptedClipCandidateId] },
			}),
			`request ${format} export`,
		);
	}

	return {
		tenantId,
		tenantName: content.tenantName,
		ownerContext,
		superAdminContext,
		inviteToken,
		inviteeToken,
		roleIds: {
			editor: roleIdByName[content.roles[0]?.name ?? ""] ?? "",
			reviewer: roleIdByName[content.roles[1]?.name ?? ""] ?? "",
			owner: ownerRoleId,
		},
		organizationIds,
		styleGuideId,
		referenceVideoId,
		sourceMediaId,
		clipCandidateIds,
		adoptedClipCandidateId,
	};
};
