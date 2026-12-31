import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The real worker runs with local D1, R2 and queue; the AI answers are fake.
// Every step goes through the browser, the way a member would use the app.

const SUPER_ADMIN = {
	email: "superadmin@example.com",
	password: "e2e-super-admin-1",
};
const OWNER = { email: "owner@example.com", password: "e2e-owner-password-1" };
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR ?? "";

/** A short generated video with an audio track, in WebM so Chromium can decode it. */
const makeVideo = (): string => {
	const dir = mkdtempSync(join(tmpdir(), "stylecut-e2e-video-"));
	const file = join(dir, "sample.webm");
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
			"libvpx",
			"-b:v",
			"300k",
			"-c:a",
			"libopus",
			file,
		],
		{ stdio: "ignore" },
	);
	return file;
};

const signIn = async (page: Page, email: string, password: string) => {
	await page.goto("/login");
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(password);
	await page.getByRole("button", { name: "ログイン" }).click();
};

const shot = async (page: Page, name: string) => {
	if (SCREENSHOT_DIR !== "") {
		await page.screenshot({
			path: join(SCREENSHOT_DIR, `${name}.png`),
			fullPage: true,
		});
	}
};

test.describe.configure({ mode: "serial" });

test("sign in, create tenant, accept invitation, style guide, register media", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	const videoPath = makeVideo();
	const adminContext = await browser.newContext({
		baseURL: "http://127.0.0.1:8787",
	});
	const admin = await adminContext.newPage();

	// 1. Sign in as the SuperAdmin and create a tenant through the create screen.
	await signIn(admin, SUPER_ADMIN.email, SUPER_ADMIN.password);
	await expect(admin).toHaveURL(/\/tenants/);
	await admin.goto("/tenants/new");
	await admin.getByLabel("名前").fill("Example Tenant E2E");
	await admin.getByLabel("Owner のメールアドレス").fill(OWNER.email);
	await admin.getByRole("button", { name: "確認へ進む" }).click();
	await admin.getByRole("button", { name: "テナントを作成" }).click();
	const inviteUrl = await admin
		.locator("dd")
		.filter({ hasText: "/invitations/accept?token=" })
		.first()
		.textContent();
	expect(inviteUrl).not.toBeNull();
	await admin.getByRole("button", { name: "テナントを開く" }).click();
	await admin.waitForURL(/\/tenants\/[^/]+$/);
	const tenantBase = new URL(admin.url()).pathname;

	// 2. Accept the invitation as the owner, in a separate browser context.
	const ownerContext = await browser.newContext({
		baseURL: "http://127.0.0.1:8787",
	});
	const owner = await ownerContext.newPage();
	const invite = new URL(inviteUrl ?? "", "http://127.0.0.1:8787");
	await owner.goto(invite.pathname + invite.search);
	await owner.getByLabel("名前").fill("Example Owner");
	await owner.locator("#invitation-password").fill(OWNER.password);
	await owner.getByLabel("パスワード（確認）").fill(OWNER.password);
	await owner.getByRole("button", { name: "登録" }).click();
	await owner.goto(tenantBase);
	await expect(owner.getByRole("heading", { level: 1 }).first()).toBeVisible();
	await shot(owner, "e2e-owner-dashboard");

	// 3. Create a style guide.
	await owner.goto(`${tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "制作基準を作成" }).click();
	await owner.getByLabel("名前").fill("Example style guide");
	await owner.getByRole("button", { name: "作成", exact: true }).click();
	await expect(owner.getByText("Example style guide").first()).toBeVisible();

	// 4. Register the generated video with the consent, then see it listed.
	await owner.goto(`${tenantBase}/source-media/new`);
	await owner.locator("#source-media-name").fill("Example recording");
	await owner.locator('input[name="file"]').setInputFiles(videoPath);
	await owner.locator('input[name="rightsConfirmed"]').check();
	await owner.getByRole("button", { name: "登録" }).click();
	await owner.waitForURL(/\/source-media$/, { timeout: 600_000 });
	await expect(owner.getByText("Example recording").first()).toBeVisible({
		timeout: 60_000,
	});
	await shot(owner, "e2e-media-listed");
});
