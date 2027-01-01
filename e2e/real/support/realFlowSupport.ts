import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser, BrowserContext, Page } from "@playwright/test";

// Shared by the real-worker specs. Each spec file makes its own tenant, so the
// files do not depend on each other and can run in any order against one server.

export const SUPER_ADMIN = {
	email: "superadmin@example.com",
	password: "e2e-super-admin-1",
};

const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? "";

/** A label unique to one test run, so repeated runs against one database do not collide. */
export const uniqueSuffix = (): string =>
	`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A short generated MP4 with an audio track; Chromium decodes VP9 and Opus in MP4. */
export const makeVideo = (): string => {
	const dir = mkdtempSync(join(tmpdir(), "stylecut-e2e-video-"));
	const file = join(dir, "sample.mp4");
	execFileSync(
		"/usr/bin/ffmpeg",
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-y",
			"-f",
			"lavfi",
			"-i",
			"testsrc=size=640x360:rate=25",
			"-f",
			"lavfi",
			"-i",
			"sine=frequency=440:sample_rate=48000",
			"-t",
			"20",
			"-c:v",
			"libvpx-vp9",
			"-b:v",
			"300k",
			"-c:a",
			"libopus",
			"-f",
			"mp4",
			file,
		],
		{ stdio: "ignore" },
	);
	return file;
};

export const signIn = async (page: Page, email: string, password: string) => {
	await page.goto("/login");
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(password);
	await page.getByRole("button", { name: "ログイン" }).click();
};

export const shot = async (page: Page, name: string) => {
	if (SCREENSHOT_DIR !== "") {
		await page.screenshot({
			path: join(SCREENSHOT_DIR, `${name}.png`),
			fullPage: true,
		});
	}
};

export const newBrowserContext = (browser: Browser): Promise<BrowserContext> =>
	browser.newContext({
		baseURL: `http://127.0.0.1:${process.env.REAL_SERVER_PORT ?? 8787}`,
	});

export type TenantFixture = {
	tenantBase: string;
	ownerEmail: string;
	ownerPassword: string;
	ownerPage: Page;
	ownerContext: BrowserContext;
};

/**
 * Creates a tenant as the SuperAdmin on the create screen, then accepts the
 * invitation as its Owner in a separate browser context. Returns the Owner's
 * page, signed in and on the tenant dashboard.
 */
export const createTenantWithOwner = async (
	browser: Browser,
	label: string,
): Promise<TenantFixture> => {
	const suffix = uniqueSuffix();
	const ownerEmail = `owner-${suffix}@example.com`;
	const ownerPassword = `e2e-owner-${suffix}-pass`;
	const adminContext = await newBrowserContext(browser);
	const admin = await adminContext.newPage();
	await signIn(admin, SUPER_ADMIN.email, SUPER_ADMIN.password);
	await admin.waitForURL(/\/tenants$/);
	await admin.goto("/tenants/new");
	await admin.getByLabel("名前").fill(`Example Tenant ${label} ${suffix}`);
	await admin.getByLabel("Owner のメールアドレス").fill(ownerEmail);
	await admin.getByRole("button", { name: "確認へ進む" }).click();
	await admin.getByRole("button", { name: "テナントを作成" }).click();
	const inviteUrl = await admin
		.locator("dd")
		.filter({ hasText: "/invitations/accept?token=" })
		.first()
		.textContent();
	if (inviteUrl === null) {
		throw new Error("The create screen did not show the invitation URL");
	}
	await admin.getByRole("button", { name: "テナントを開く" }).click();
	await admin.waitForURL(/\/tenants\/[^/]+$/);
	const tenantBase = new URL(admin.url()).pathname;
	await adminContext.close();

	const ownerContext = await newBrowserContext(browser);
	const ownerPage = await ownerContext.newPage();
	const invite = new URL(
		inviteUrl,
		`http://127.0.0.1:${process.env.REAL_SERVER_PORT ?? 8787}`,
	);
	await ownerPage.goto(invite.pathname + invite.search);
	await ownerPage.getByLabel("名前").fill("Example Owner");
	await ownerPage.locator("#invitation-password").fill(ownerPassword);
	await ownerPage.getByLabel("パスワード（確認）").fill(ownerPassword);
	await ownerPage.getByRole("button", { name: "登録" }).click();
	// The app opens the tenant itself once the acceptance is answered. Navigating
	// before that would cancel the request and send the page without its cookie.
	await ownerPage.waitForURL((url) => url.pathname === tenantBase);
	return {
		tenantBase,
		ownerEmail,
		ownerPassword,
		ownerPage,
		ownerContext,
	};
};

/**
 * Waits until the screen has finished loading its data. The loading state is a
 * status message of the screen, so it is gone once the data has arrived.
 */
export const waitForScreenLoaded = async (page: Page): Promise<void> => {
	await page
		.getByRole("status")
		.filter({ hasText: "読み込み中です" })
		.waitFor({ state: "hidden", timeout: 120_000 });
};
