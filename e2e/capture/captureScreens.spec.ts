import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type BrowserContext, type Page, test } from "@playwright/test";
import { parseRoute } from "../../web/src/routing/routes";
import {
	loadCaptureContent,
	type SeededData,
	seedEmptyTenant,
	seedSampleData,
} from "./seedSampleData";

// Captures every screen of the app from the real local worker, at 1280 px
// (PC) and 390 px (phone). The output directory comes from CAPTURE_DIR, set by
// scripts/captureScreens.sh. The route list follows web/src/routing/routes.ts;
// each path is checked against the router so a stale path fails the run.

const outputDirectory = process.env.CAPTURE_DIR ?? "";
// The content directory given to the capture, when it is given. With content,
// no neutral sample text may remain on a page.
const contentDirectory = process.env.CAPTURE_CONTENT_DIR || undefined;
const neutralText = /Example|example\.com|サンプル/;
const phoneScreenHeight = 844;
const videoIndicatorSettleMs = 2000;
const widths = [
	{ key: "pc", width: 1280, height: 800 },
	{ key: "phone", width: 390, height: 844 },
] as const;

type Account = "anonymous" | "superAdmin" | "owner";
type ScreenSpec = {
	name: string;
	account: Account;
	path: (seed: SeededData) => string;
	kind: ReturnType<typeof parseRoute>["kind"];
};

const screens: readonly ScreenSpec[] = [
	{
		name: "login",
		account: "anonymous",
		path: () => "/login",
		kind: "login",
	},
	{
		name: "tenants",
		account: "superAdmin",
		path: () => "/tenants",
		kind: "tenants",
	},
	{
		name: "tenant-create",
		account: "superAdmin",
		path: () => "/tenants/new",
		kind: "tenantCreate",
	},
	{
		name: "invitation-accept",
		account: "anonymous",
		path: (seed) => `/invitations/accept?token=${seed.inviteeToken}`,
		kind: "invitationAccept",
	},
	{
		name: "profile",
		account: "owner",
		path: () => "/profile",
		kind: "profile",
	},
	{
		name: "tenant-dashboard",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}`,
		kind: "tenantDashboard",
	},
	{
		name: "tenant-users",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/users`,
		kind: "tenantUsers",
	},
	{
		name: "tenant-user-import",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/users/imports/new`,
		kind: "tenantUserImport",
	},
	{
		name: "tenant-organizations",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/organizations`,
		kind: "tenantOrganizations",
	},
	{
		name: "tenant-organization-import",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/organizations/imports/new`,
		kind: "tenantOrganizationImport",
	},
	{
		name: "tenant-invitations",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/invitations`,
		kind: "tenantInvitations",
	},
	{
		name: "tenant-roles",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/roles`,
		kind: "tenantRoles",
	},
	{
		name: "tenant-role-detail",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/roles/${seed.roleIds.editor}`,
		kind: "tenantRoleDetail",
	},
	{
		name: "tenant-settings",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/settings`,
		kind: "tenantSettings",
	},
	{
		name: "source-media",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/source-media`,
		kind: "sourceMedia",
	},
	{
		name: "source-media-new",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/source-media/new`,
		kind: "sourceMediaNew",
	},
	{
		name: "style-guides",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/style-guides`,
		kind: "styleGuides",
	},
	{
		name: "style-guide-rules",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/style-guides/${seed.styleGuideId}`,
		kind: "styleGuideDetail",
	},
	{
		name: "style-guide-reference-videos",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/style-guides/${seed.styleGuideId}?tab=reference-videos`,
		kind: "styleGuideDetail",
	},
	{
		name: "style-guide-edit",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/style-guides/${seed.styleGuideId}/edit`,
		kind: "styleGuideEdit",
	},
	{
		name: "reference-video-new",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/style-guides/${seed.styleGuideId}/reference-videos/new`,
		kind: "referenceVideoNew",
	},
	{
		name: "clip-candidates",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/source-media/${seed.sourceMediaId}/clip-candidates`,
		kind: "clipCandidates",
	},
	{
		name: "clip-subtitles",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/clip-candidates/${seed.adoptedClipCandidateId}/subtitles`,
		kind: "clipSubtitles",
	},
	{
		name: "clip-checks",
		account: "owner",
		path: (seed) =>
			`/tenants/${seed.tenantId}/clip-candidates/${seed.adoptedClipCandidateId}/checks`,
		kind: "clipChecks",
	},
	{
		name: "exports",
		account: "owner",
		path: (seed) => `/tenants/${seed.tenantId}/exports`,
		kind: "exports",
	},
];

// Runs in the page. Each video is seeked to a frame inside it and the capture
// waits until that frame is presented, so a screenshot never shows the grey
// box of a video that has not decoded. A video that does not present a frame
// makes the script reject with the reason.
const drawVideoFramesScript = `(async () => {
	const limitMs = 15000;
	const withLimit = (promise, reason) =>
		new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error(reason)), limitMs);
			promise.then(
				(value) => {
					clearTimeout(timer);
					resolve(value);
				},
				(error) => {
					clearTimeout(timer);
					reject(error);
				},
			);
		});
	const eventOf = (video, name) =>
		new Promise((resolve) =>
			video.addEventListener(name, () => resolve(), { once: true }),
		);
	const presentedFrame = (video) =>
		new Promise((resolve) => video.requestVideoFrameCallback(() => resolve()));
	const loadedEvents = [
		"loadeddata",
		"canplay",
		"canplaythrough",
		"seeked",
		"progress",
	];
	const isLoaded = (video) => video.readyState >= 4 && !video.seeking;
	const loaded = (video) =>
		new Promise((resolve) => {
			if (isLoaded(video)) {
				resolve();
				return;
			}
			const check = () => {
				if (!isLoaded(video)) return;
				for (const name of loadedEvents) {
					video.removeEventListener(name, check);
				}
				resolve();
			};
			for (const name of loadedEvents) {
				video.addEventListener(name, check);
			}
		});
	const twoAnimationFrames = () =>
		new Promise((resolve) =>
			requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
		);
	const videos = Array.from(document.querySelectorAll("video"));
	for (const video of videos) {
		if (video.readyState < 2) {
			await withLimit(eventOf(video, "loadeddata"), "metadata never loaded");
		}
		const target = Math.min(0.5, video.duration / 2);
		const presented = presentedFrame(video);
		const seeked = eventOf(video, "seeked");
		video.currentTime = target;
		await withLimit(seeked, "seek never finished");
		await withLimit(presented, "no frame was presented after the seek");
		if (video.videoWidth === 0 || video.readyState < 2) {
			throw new Error("the video presented no picture");
		}
		// The browser draws its loading spinner over the frame until the data
		// for the current position is buffered, so wait for that state too.
		await withLimit(loaded(video), "the video never finished loading");
		await withLimit(twoAnimationFrames(), "the page never repainted");
	}
	return videos.length;
})()`;

// Runs in the page just before the screenshot. It records each video's loading
// state, so a capture shows whether the browser still loads or seeks the file.
const videoStatesScript = `Array.from(document.querySelectorAll("video")).map((video) => {
	const buffered = video.buffered.length
		? video.buffered.end(video.buffered.length - 1).toFixed(1)
		: "0";
	return \`readyState=\${video.readyState} networkState=\${video.networkState} seeking=\${video.seeking} buffered=\${buffered}s of \${video.duration.toFixed(1)}s\`;
})`;

type Finding = {
	name: string;
	width: (typeof widths)[number]["key"];
	videoFrames: number;
	videoStates: string[];
	file: string;
	finalPath: string;
	httpErrors: string[];
	consoleErrors: string[];
	wider: boolean;
	scrollWidth: number;
	neutralText: string[];
};

const settle = async (page: Page) => {
	await page.waitForLoadState("load");
	// Loading texts disappear when the data has arrived; a page that never
	// shows one is ready as soon as the load event fired.
	await page
		.waitForFunction(
			"!/読み込み中|Loading/.test(document.body.textContent)",
			undefined,
			{
				timeout: 20_000,
			},
		)
		.catch(() => undefined);
	await page.waitForTimeout(800);
};

const capture = async (
	context: BrowserContext,
	baseURL: string,
	screen: ScreenSpec,
	path: string,
	width: (typeof widths)[number],
): Promise<Finding> => {
	const page = await context.newPage();
	await page.setViewportSize({ width: width.width, height: width.height });
	const httpErrors: string[] = [];
	const consoleErrors: string[] = [];
	const origin = new URL(baseURL).origin;
	page.on("response", (response) => {
		if (response.status() >= 400 && response.url().startsWith(origin)) {
			httpErrors.push(
				`${response.status()} ${new URL(response.url()).pathname}`,
			);
		}
	});
	page.on("console", (message) => {
		if (message.type() === "error") {
			consoleErrors.push(message.text());
		}
	});
	page.on("pageerror", (error) => {
		consoleErrors.push(`pageerror: ${error.message}`);
	});
	await page.goto(path, { waitUntil: "load" });
	await settle(page);
	const finalPath = new URL(page.url()).pathname;
	const bodyText = (await page.evaluate("document.body.innerText")) as string;
	const neutralHits = contentDirectory
		? (bodyText.match(new RegExp(neutralText.source, "g")) ?? [])
		: [];
	const scrollWidth = (await page.evaluate(
		"document.documentElement.scrollWidth",
	)) as number;
	const scrollHeight = (await page.evaluate(
		"document.documentElement.scrollHeight",
	)) as number;
	// The viewport is made as tall as the page, so a bar fixed to the bottom
	// of the screen sits at the bottom of the image, as on a device, instead
	// of in the middle of a full-page capture.
	const file = join(outputDirectory, `${screen.name}-${width.key}.png`);
	await page.setViewportSize({
		width: width.width,
		height: Math.max(scrollHeight, width.height),
	});
	const videoFrames = (await page.evaluate(drawVideoFramesScript)) as number;
	await page.waitForTimeout(videoIndicatorSettleMs);
	const videoStates = (await page.evaluate(videoStatesScript)) as string[];
	await page.screenshot({ path: file });
	if (width.key === "phone" && scrollHeight > phoneScreenHeight) {
		for (
			let part = 0, top = 0;
			top < scrollHeight;
			part += 1, top = part * phoneScreenHeight
		) {
			await page.screenshot({
				path: join(
					outputDirectory,
					`${screen.name}-phone-part-${part + 1}.png`,
				),
				clip: {
					x: 0,
					y: top,
					width: width.width,
					height: Math.min(phoneScreenHeight, scrollHeight - top),
				},
			});
		}
	}
	await page.close();
	return {
		name: screen.name,
		width: width.key,
		videoFrames,
		videoStates,
		file,
		finalPath,
		httpErrors,
		consoleErrors,
		wider: scrollWidth > width.width,
		scrollWidth,
		neutralText: neutralHits,
	};
};

test("captures every screen at PC and phone width", async ({ browser }) => {
	test.setTimeout(30 * 60_000);
	if (outputDirectory === "") {
		throw new Error("CAPTURE_DIR is not set; run scripts/captureScreens.sh");
	}
	mkdirSync(outputDirectory, { recursive: true });
	const baseURL = test.info().project.use.baseURL ?? "";
	const { content, media } = loadCaptureContent(contentDirectory);
	const seed = await seedSampleData(baseURL, content, media);
	const empty = await seedEmptyTenant(baseURL);
	const contexts: Record<Account | "emptyOwner", BrowserContext> = {
		anonymous: await browser.newContext({ baseURL }),
		superAdmin: await browser.newContext({
			baseURL,
			storageState: await seed.superAdminContext.storageState(),
		}),
		owner: await browser.newContext({
			baseURL,
			storageState: await seed.ownerContext.storageState(),
		}),
		emptyOwner: await browser.newContext({
			baseURL,
			storageState: await empty.ownerContext.storageState(),
		}),
	};

	const findings: Finding[] = [];
	for (const screen of screens) {
		const path = screen.path(seed);
		const url = new URL(path, "http://capture.invalid");
		const routed = parseRoute(url.pathname, url.search);
		if (routed.kind !== screen.kind) {
			throw new Error(
				`${screen.name}: ${path} is routed to ${routed.kind}, not ${screen.kind}`,
			);
		}
		for (const width of widths) {
			findings.push(
				await capture(contexts[screen.account], baseURL, screen, path, width),
			);
		}
	}

	// Each list screen once with no data: the empty tenant has no source media
	// or style guide, so its list screens show the empty state.
	const emptyScreens: readonly ScreenSpec[] = [
		"tenant-users",
		"tenant-organizations",
		"tenant-invitations",
		"tenant-roles",
		"source-media",
		"style-guides",
		"exports",
	].map((name) => {
		const found = screens.find((screen) => screen.name === name);
		if (found === undefined) throw new Error(`${name} is not a screen`);
		return {
			...found,
			name: `${name}-empty`,
			account: "owner" as const,
			path: () => found.path({ ...seed, tenantId: empty.tenantId }),
		};
	});
	for (const screen of emptyScreens) {
		for (const width of widths) {
			findings.push(
				await capture(
					contexts.emptyOwner,
					baseURL,
					screen,
					screen.path(seed),
					width,
				),
			);
		}
	}
	const leftovers = findings.filter(
		(finding) => finding.neutralText.length > 0,
	);
	if (leftovers.length > 0) {
		throw new Error(
			`The neutral sample text remains on: ${leftovers.map((f) => `${f.name}/${f.width} ${f.neutralText.join(",")}`).join("; ")}`,
		);
	}

	const lines = findings.map((finding) =>
		[
			`${finding.name}/${finding.width}`,
			finding.file,
			`videos=${finding.videoFrames} drawn`,
			`states=[${finding.videoStates.join("; ")}]`,
			`final=${finding.finalPath}`,
			`http=[${finding.httpErrors.join(", ")}]`,
			`console=[${finding.consoleErrors.join(" | ")}]`,
			`wider=${finding.wider ? `yes (scrollWidth ${finding.scrollWidth})` : "no"}`,
		].join("  "),
	);
	console.log(
		`CAPTURE RESULT (${findings.length} images)\n${lines.join("\n")}`,
	);
});
