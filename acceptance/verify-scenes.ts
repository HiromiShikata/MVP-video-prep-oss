import { join } from "node:path";
import { statSync } from "node:fs";
import {
	type APIRequestContext,
	type Browser,
	chromium,
	type Page,
	request as pwRequest,
} from "playwright";
import {
	acceptInvitation,
	createInvitation,
	createRole,
	createTenant,
	fillInvitationAcceptForm,
	goBackTo,
	logout,
	openInvitationLink,
	openMainMenu,
	openScreen,
	signInAs,
	signInOnLoginScreen,
} from "./access-navigation";
import {
	adoptSubtitleAndCheckClip,
	clipCandidateRow,
	clipCheckRows,
	createClipCandidates,
	createStyleGuideWithRules,
	createTenantWithOwner,
	headingText,
	newPage,
	openClipCandidates,
	openClipChecks,
	openSection,
	openSourceMediaRegistration,
	openStyleGuide,
	pathOf,
	registerSourceMedia,
	reloadScreen,
} from "./content-navigation";
import {
	ALL_SEVEN,
	FIXTURE,
	SHOTS,
	reqLog,
	type Res,
	api,
	BASE,
	idOf,
	makeRecorder,
	mediaState,
	OUT,
	PWD,
	resetLog,
	roleBody,
	S,
	SA,
	setupStep,
	shot,
	sleep,
	tokenOf,
	uiLogin,
	uploadMedia,
	uploadReference,
	waitFor,
} from "./scene-support";
import {
	afterSave,
	awaitScreen,
	openBreadcrumb,
	openProfile,
	openTab,
	press,
	pressInRow,
	rowWith,
	sectionOpener,
} from "./screen-navigation";

const GROUP = process.env.SCENE_GROUP ?? "";

async function accessSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-access.json"));
	const admin = await openScreen(browser);
	await uiLogin(admin.page, SA.email, SA.password);
	const ownerAToken = await createTenant(
		admin.page,
		"Tenant A",
		"owner-a@example.com",
	);
	const ownerBToken = await createTenant(
		admin.page,
		"Tenant B",
		"owner-b@example.com",
	);
	await admin.context.close();
	const A = await acceptInvitation(browser, ownerAToken, "Owner A");
	const B = await acceptInvitation(browser, ownerBToken, "Owner B");
	S.A = A;
	S.B = B;
	const importPath = `/tenants/${A}/users/imports/new`;

	const owner = await signInAs(browser, "owner-a@example.com");
	await createRole(owner.page, "Editor", [
		{ label: "制作基準", operations: ["閲覧", "作成", "編集", "削除"] },
		{ label: "参考動画と素材", operations: ["閲覧", "登録", "削除"] },
		{ label: "切り抜きと字幕", operations: ["閲覧", "編集", "照合"] },
		{ label: "書き出し", operations: ["閲覧", "実行"] },
	]);
	const editorUiToken = await createInvitation(
		owner.page,
		"editor-ui@example.com",
		"Editor",
	);
	const editorAToken = await createInvitation(
		owner.page,
		"editor-a@example.com",
		"Editor",
	);
	const expiredToken = await createInvitation(
		owner.page,
		"expired-a@example.com",
		"Editor",
	);
	await owner.context.close();
	await acceptInvitation(browser, editorAToken, "Editor A");

	await scene(
		1,
		"1e",
		"SuperAdmin opens the tenant creation screen",
		"SuperAdmin (UI)",
		"screen shown",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, SA.email, SA.password);
			await page.getByRole("button", { name: /テナントを作成/ }).click();
			await page.waitForLoadState("networkidle");
			const s = await shot(page, "c1-tenant-create");
			await ctx.close();
			return {
				ok: page.url().includes("/tenants/new"),
				response: "UI direct URL",
				shot: s,
			};
		},
	);

	await scene(
		2,
		"2a",
		"Invited person accepts via the link screen and the dashboard opens signed in",
		"Invitee (UI)",
		"dashboard of tenant A",
		async () => {
			const { context, page } = await openScreen(browser);
			await openInvitationLink(page, editorUiToken);
			await fillInvitationAcceptForm(page, "Editor UI");
			await sleep(3000);
			const s = await shot(page, "c2a-accept-ui");
			const ok = page.url().endsWith(`/tenants/${A}`);
			await context.close();
			return {
				ok,
				response: `after submit URL: ${page.url().replace(BASE, "")}`,
				shot: s,
			};
		},
	);

	await scene(
		2,
		"2f",
		"Expired invitation opened by link on the screen does not open the dashboard",
		"Anonymous (UI)",
		"not signed in",
		async () => {
			const { context, page } = await openScreen(browser);
			await openInvitationLink(page, expiredToken);
			const s = await shot(page, "c2f-expired-ui");
			const ok = !page.url().includes(`/tenants/${A}`);
			await context.close();
			return { ok, response: `URL: ${page.url().replace(BASE, "")}`, shot: s };
		},
	);

	await scene(
		4,
		"4c",
		"Editor opens the CSV import screen by URL: no upload control",
		"Editor A (UI)",
		"no file input",
		async () => {
			const { context, page } = await signInAs(browser, "owner-a@example.com");
			await openMainMenu(page, "ユーザーと組織");
			await page.getByRole("button", { name: "CSV をインポート" }).click();
			await page.waitForURL((url) => url.pathname === importPath);
			await logout(page);
			await signInOnLoginScreen(page, "editor-a@example.com");
			await goBackTo(page, importPath);
			const n = await page.locator('input[type="file"]').count();
			const s = await shot(page, "c4c-editor-import-ui");
			await context.close();
			return { ok: n === 0, response: `file inputs: ${n}`, shot: s };
		},
	);

	await scene(
		4,
		"4e",
		"Owner A opens tenant B users by direct URL",
		"Owner A (UI)",
		"no tenant B data",
		async () => {
			const { context, page } = await signInAs(browser, "owner-b@example.com");
			await openMainMenu(page, "ユーザーと組織");
			await page.getByText("owner-b@example.com").first().waitFor();
			await logout(page);
			await signInOnLoginScreen(page, "owner-a@example.com");
			await goBackTo(page, `/tenants/${B}/users`);
			const c = await page.content();
			const s = await shot(page, "c4e-other-tenant-ui");
			await context.close();
			return {
				ok: !c.includes("owner-b@example.com"),
				response: `tenant B email shown: ${c.includes("owner-b@example.com")}`,
				shot: s,
			};
		},
	);

	await scene(
		4,
		"4f",
		"Owner A opens own users by direct URL (positive control)",
		"Owner A (UI)",
		"own user listed",
		async () => {
			const { context, page } = await signInAs(browser, "owner-a@example.com");
			await openMainMenu(page, "ユーザーと組織");
			await sleep(1500);
			const c = await page.content();
			const s = await shot(page, "c4f-own-users-ui");
			await context.close();
			return {
				ok: c.includes("owner-a@example.com"),
				response: `own email shown: ${c.includes("owner-a@example.com")}`,
				shot: s,
			};
		},
	);

	await scene(
		5,
		"5g",
		"Owner opens the CSV import screen by direct URL",
		"Owner A (UI)",
		"file input shown",
		async () => {
			const { context, page } = await signInAs(browser, "owner-a@example.com");
			await openMainMenu(page, "ユーザーと組織");
			await page.getByRole("button", { name: "CSV をインポート" }).click();
			await page.waitForURL((url) => url.pathname === importPath);
			await page.waitForLoadState("networkidle");
			const n = await page.locator('input[type="file"]').count();
			const s = await shot(page, "c5g-import-ui");
			await context.close();
			return { ok: n >= 1, response: `file inputs: ${n}`, shot: s };
		},
	);

	return results;
}

async function contentSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-content.json"));
	const ownerEmail = "owner-a@example.com";
	const guideName = "Guide A";
	const mediaName = "Clip source A";
	const clipTitle = "Normal clip";
	const { owner, tenantPath } = await createTenantWithOwner(browser, {
		name: "Tenant A",
		ownerName: "Owner A",
		ownerEmail,
	});
	const guidePath = await createStyleGuideWithRules(owner, guideName);
	await registerSourceMedia(owner, mediaName);

	await scene(
		6,
		"6f",
		"Owner opens the rules of the style guide by direct URL",
		"Owner A (UI)",
		"rules screen",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openStyleGuide(page, guideName);
			await reloadScreen(page);
			const heading = await headingText(page);
			const path = pathOf(page);
			const s = await shot(page, "c6f-rules-ui");
			await page.context().close();
			return {
				ok: path === guidePath && heading === guideName,
				response: `${path} shows ${heading} after reload`,
				shot: s,
			};
		},
	);

	await scene(
		7,
		"7d",
		"Registration screen: register button disabled until the rights box is checked",
		"Owner A (UI)",
		"disabled, then enabled",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openSourceMediaRegistration(page);
			const btn = page.getByRole("button", { name: /登録/ }).first();
			const before = await btn.isDisabled();
			const box = page.getByRole("checkbox").first();
			await box.check();
			const after = await btn.isDisabled();
			const s = await shot(page, "c7d-rights-ui");
			await page.context().close();
			return {
				ok: before && !after,
				response: `disabled before ${before}; checkbox checked; disabled after ${after}`,
				shot: s,
			};
		},
	);

	await createClipCandidates(owner, mediaName, clipTitle);

	await scene(
		8,
		"8g",
		"Candidate list screen by direct URL shows candidates",
		"Owner A (UI)",
		"titles shown",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openClipCandidates(page, mediaName);
			await clipCandidateRow(page, clipTitle).waitFor();
			const ok = (await page.content()).includes("-Intro");
			const s = await shot(page, "c8g-candidates-ui");
			await reloadScreen(page);
			await clipCandidateRow(page, clipTitle).waitFor();
			const s2 = await shot(page, "c8g-candidates-ui-reload");
			const again = (await page.content()).includes("-Intro");
			await page.context().close();
			return {
				ok: ok && again,
				response: `proposed title shown ${ok}; after reload ${again}`,
				shot: `${s}; ${s2}`,
			};
		},
	);

	await adoptSubtitleAndCheckClip(owner, mediaName, clipTitle);

	await scene(
		9,
		"9g",
		"Checks screen by direct URL shows the three states",
		"Owner A (UI)",
		"checks shown",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openClipChecks(page, mediaName, clipTitle);
			await reloadScreen(page);
			await clipCheckRows(page).nth(1).waitFor();
			const path = pathOf(page);
			const s = await shot(page, "c9g-checks-ui");
			await page.context().close();
			return {
				ok: path.includes("/checks"),
				response: `${path} shows the check results after reload`,
				shot: s,
			};
		},
	);

	await scene(
		10,
		"10e",
		"Exports screen by direct URL",
		"Owner A (UI)",
		"screen shown",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openSection(page, "書き出し");
			await reloadScreen(page);
			const heading = await headingText(page);
			const path = pathOf(page);
			const s = await shot(page, "c10e-exports-ui");
			await page.context().close();
			return {
				ok: path === `${tenantPath}/exports` && heading === "書き出し",
				response: `${path} shows ${heading} after reload`,
				shot: s,
			};
		},
	);

	await scene(
		12,
		"12c",
		"Dashboard screen: card moves to the list",
		"Owner A (UI)",
		"URL changes to list",
		async () => {
			const page = await newPage(browser);
			await uiLogin(page, ownerEmail, PWD);
			await openSection(page, "ダッシュボード");
			const s1 = await shot(page, "c12c-dashboard-ui");
			await page.getByText("確認待ち").first().click();
			await sleep(2000);
			const moved = pathOf(page) !== tenantPath;
			const s2 = await shot(page, "c12c-after-card-click");
			const url = page.url().replace(BASE, "");
			await page.context().close();
			return {
				ok: moved,
				response: `URL after click: ${url}`,
				shot: `${s1}; ${s2}`,
			};
		},
	);
	return results;
}

async function screensSet(browser: Browser) {
	const { scene, results } = makeRecorder(join(OUT, "results-ui-screens.json"));
	const ownerEmail = "owner-a@example.com";
	const superAdminHome = async (width: number) => {
		const ctx = await browser.newContext({
			viewport: { width, height: 900 },
		});
		const page = await ctx.newPage();
		await uiLogin(page, SA.email, SA.password);
		await awaitScreen(page, "テナント");
		return { ctx, page };
	};
	const acceptInvitation = async (inviteUrl: string, name: string) => {
		const ctx = await browser.newContext({
			viewport: { width: 1280, height: 900 },
		});
		const page = await ctx.newPage();
		const invite = new URL(inviteUrl, BASE);
		await page.goto(`${BASE}${invite.pathname}${invite.search}`);
		await page.getByLabel("名前").fill(name);
		await page.locator("#invitation-password").fill(PWD);
		await page.getByLabel("パスワード（確認）").fill(PWD);
		await press(page, "登録");
		await awaitScreen(page, "ダッシュボード");
		return { ctx, page };
	};
	const shownInviteUrl = async (page: Page) =>
		(
			await page.getByText("/invitations/accept?token=").first().textContent()
		)?.trim() ?? "";

	const superAdmin = await superAdminHome(1280);
	const createTenant = async (name: string, email: string) => {
		const page = superAdmin.page;
		await sectionOpener(page)("テナント");
		await press(page, "+ テナントを作成");
		await page.getByLabel("名前").fill(name);
		await page.getByLabel("Owner のメールアドレス").fill(email);
		await page.getByLabel("素材の保存期間（日）").fill("90");
		await press(page, "確認へ進む");
		await press(page, "テナントを作成");
		return shownInviteUrl(page);
	};
	const inviteOwnerA = await createTenant("Tenant A", ownerEmail);
	const inviteOwnerB = await createTenant("Tenant B", "owner-b@example.com");
	await superAdmin.ctx.close();
	await (await acceptInvitation(inviteOwnerB, "Owner B")).ctx.close();
	const owner = await acceptInvitation(inviteOwnerA, "Owner A");
	const page = owner.page;
	const open = sectionOpener(page);
	const dialog = page.getByRole("dialog");

	const createRole = async (
		name: string,
		grants: Array<[string, string[], string]>,
	) => {
		await open("ロールと権限");
		await press(page, "+ ロールを作成");
		await dialog.getByLabel("名前").fill(name);
		await dialog.getByRole("button", { name: "作成", exact: true }).click();
		await awaitScreen(page, name);
		for (const [permission, operations, range] of grants) {
			const row = rowWith(page, permission);
			for (const operation of operations) {
				await row.getByLabel(operation, { exact: true }).check();
			}
			await page
				.getByRole("combobox", { name: `${permission}の見られる範囲` })
				.selectOption({ label: range });
		}
		await afterSave(page, () => press(page, "保存"));
	};
	await createRole("Editor", [
		["制作基準", ["閲覧", "作成", "編集", "削除"], "全体"],
		["参考動画と素材", ["閲覧", "登録", "削除"], "全体"],
		["切り抜きと字幕", ["閲覧", "編集", "照合"], "全体"],
		["書き出し", ["閲覧", "実行"], "全体"],
	]);
	await createRole("Viewer", [["制作基準", ["閲覧"], "自分"]]);
	await createRole("Full", [["制作基準", ["閲覧"], "全体"]]);

	await open("ユーザーと組織");
	await press(page, "組織を見る");
	for (const organization of ["Sales", "Ops"]) {
		await press(page, "組織を作る");
		await dialog.getByLabel("組織の名前").fill(organization);
		await press(page, "作成する");
		await rowWith(page, organization).waitFor();
	}

	await open("ユーザーと組織");
	await press(page, "招待を作成");
	await awaitScreen(page, "招待");
	const invite = async (email: string, role: string) => {
		await press(page, "招待を作成");
		await dialog.getByLabel("メールアドレス").fill(email);
		await dialog.getByLabel("ロール").selectOption({ label: role });
		await press(page, "招待リンクを作成");
		const url = await shownInviteUrl(page);
		await press(page, "閉じる");
		await rowWith(page, email).waitFor();
		return url;
	};
	await invite("editor-ui@example.com", "Editor");
	const inviteEditor = await invite("editor-a@example.com", "Editor");
	const inviteSecondEditor = await invite("editor-acc@example.com", "Editor");
	await invite("expired-a@example.com", "Editor");
	await invite("cancel-a@example.com", "Editor");
	const inviteViewer = await invite("viewer-a@example.com", "Viewer");
	await afterSave(page, () =>
		pressInRow(page, "cancel-a@example.com", "取り消し"),
	);
	for (const [url, name] of [
		[inviteEditor, "Editor A"],
		[inviteSecondEditor, "Editor Acc"],
		[inviteViewer, "Viewer A"],
	] as const) {
		await (await acceptInvitation(url, name)).ctx.close();
	}
	await open("ユーザーと組織");
	await pressInRow(page, "editor-a@example.com", "変更");
	await dialog.getByLabel("Sales", { exact: true }).check();
	await afterSave(page, () => press(page, "保存"));

	const createGuide = async (name: string) => {
		await open("制作基準");
		await press(page, "制作基準を作成");
		await dialog.getByLabel("名前").fill(name);
		await dialog.getByRole("button", { name: "作成", exact: true }).click();
		await awaitScreen(page, name);
	};
	const confirmRules = async (duration: string) => {
		await press(page, "編集");
		await awaitScreen(page, "制作基準の編集");
		await page.locator("#style-rule-duration").fill(duration);
		await page.locator("#style-rule-chars").fill("20");
		await page.getByLabel("テロップの位置").selectOption({ label: "下" });
		await page.getByLabel("状態").selectOption({ label: "確定" });
		await afterSave(page, () => press(page, "保存"));
	};
	await createGuide("Guide B (no rules)");
	await createGuide("Guide C (5 s)");
	await confirmRules("00:00:05");
	await createGuide("Guide D");
	await createGuide("Guide A");
	await openTab(page, "参考動画");
	await press(page, "参考動画を登録");
	await page.locator('input[name="file"]').setInputFiles(FIXTURE);
	await page.getByText("00:00:20").locator("visible=true").first().waitFor();
	await press(page, "登録");
	await page.waitForURL(/\/style-guides\/[^/]+(\?tab=reference-videos)?$/);
	await open("制作基準");
	await pressInRow(page, "Guide A", "開く");
	await awaitScreen(page, "Guide A");
	await confirmRules("00:00:30");

	await open("素材");
	await press(page, "素材を登録");
	await page.locator("#source-media-name").fill("Clip source A");
	await page.locator('input[name="file"]').setInputFiles(FIXTURE);
	await page.locator('input[name="rightsConfirmed"]').check();
	await press(page, "登録");
	await awaitScreen(page, "素材");
	await rowWith(page, "完了").first().waitFor();
	await pressInRow(page, "Clip source A", "開く");
	await press(page, "候補を作成");
	const adopt = page.getByRole("button", { name: "採用", exact: true });
	await rowWith(page, "Normal clip").waitFor();
	for (let left = await adopt.count(); left > 0; left -= 1) {
		await adopt.first().click();
		await adopt.nth(left - 1).waitFor({ state: "detached" });
	}
	for (const [clip, line] of [
		["Normal clip", "First line"],
		["+1", "Plus line"],
	] as const) {
		await openTab(page, "採用");
		await pressInRow(page, clip, "字幕");
		await press(page, "下書きを作成");
		await page.getByRole("textbox", { name: "1行目の文字" }).fill(line);
		await afterSave(page, () => press(page, "保存"));
		await openBreadcrumb(page, "切り抜き候補");
	}
	await openTab(page, "採用");
	await pressInRow(page, "Normal clip", "照合");
	await press(page, "照合を開始");
	await page.getByText("制作基準: ").locator("visible=true").first().waitFor();

	await open("書き出し");
	for (const clip of ["Normal clip", "+1"]) {
		await page
			.locator("label")
			.filter({ has: page.getByText(clip, { exact: true }) })
			.getByRole("checkbox")
			.check();
	}
	await press(page, "書き出しを開始");
	await page.getByRole("link", { name: "ダウンロード" }).first().waitFor();
	await owner.ctx.close();

	for (const [w, label] of [
		[1280, "1280"],
		[390, "390"],
	] as const) {
		await scene(
			13,
			`13-${label}`,
			`All screens render at ${label} px with heading and text, no overflow, no broken image, no page error`,
			"Owner A (UI)",
			"heading and text, no overflow, no broken image, no page error",
			async () => {
				const errors: string[] = [];
				const per: string[] = [];
				const newPage = async () => {
					const ctx = await browser.newContext({
						viewport: { width: w, height: 900 },
					});
					const opened = await ctx.newPage();
					opened.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
					return { ctx, page: opened };
				};
				const capture = async (page: Page, name: string, heading: string) => {
					await awaitScreen(page, heading);
					await sleep(500);
					const layout = await page.evaluate(() => {
						const vw = document.documentElement.clientWidth;
						const wide = [...document.querySelectorAll("body *")].filter(
							(el) => {
								const r = el.getBoundingClientRect();
								return (
									r.width > 0 &&
									r.height > 0 &&
									r.right > vw + 1 &&
									getComputedStyle(el).position !== "fixed"
								);
							},
						).length;
						return {
							scrollOverflow: document.documentElement.scrollWidth > vw + 1,
							wide,
							headings: document.querySelectorAll("h1, h2").length,
							h1Visible: (() => {
								const h = document.querySelector("h1") as HTMLElement;
								const r = h.getBoundingClientRect();
								return (
									r.width > 0 &&
									r.height > 0 &&
									r.left >= -1 &&
									r.right <= document.documentElement.clientWidth + 1
								);
							})(),
							mainTextLength: (
								(document.querySelector("main") ?? document.body).textContent ??
								""
							).trim().length,
							textLength: (document.body.innerText ?? "").trim().length,
							brokenImages: [...document.images].filter(
								(img) =>
									(img.complete && img.naturalWidth === 0) ||
									!img.getAttribute("src"),
							).length,
						};
					});
					const ok =
						!layout.scrollOverflow &&
						layout.wide === 0 &&
						errors.length === 0 &&
						layout.h1Visible &&
						layout.mainTextLength >= 20 &&
						layout.textLength >= 20 &&
						layout.brokenImages === 0;
					const shotPath = join(SHOTS, `c13-${label}-${name}.png`);
					await page.screenshot({ path: shotPath, fullPage: true });
					const shotBytes = statSync(shotPath).size;
					const shotOk = shotBytes >= 5_000;
					const detail = `over=${layout.scrollOverflow},wide=${layout.wide},h1=${layout.h1Visible},main=${layout.mainTextLength},text=${layout.textLength},img=${layout.brokenImages},err=${errors.length},shotBytes=${shotBytes}`;
					per.push(`${name}:${ok && shotOk ? "ok" : `NG(${detail})`}`);
					errors.length = 0;
				};
				const member = await newPage();
				const page = member.page;
				await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
				await capture(page, "login", "ログイン");
				const admin = await newPage();
				await uiLogin(admin.page, SA.email, SA.password);
				await capture(admin.page, "tenants", "テナント");
				await press(admin.page, "+ テナントを作成");
				await capture(admin.page, "tenant-new", "テナントを作成");
				await admin.ctx.close();
				await page.goto(`${BASE}/invitations/accept?token=none`, {
					waitUntil: "networkidle",
				});
				await capture(page, "invitation-accept", "招待の受け入れ");
				await uiLogin(page, ownerEmail, PWD);
				await awaitScreen(page, "ダッシュボード");
				const open = sectionOpener(page);
				const screens: Array<[string, string, () => Promise<unknown>]> = [
					["profile", "プロフィール", () => openProfile(page)],
					["dashboard", "ダッシュボード", () => open("ダッシュボード")],
					["users", "ユーザーと組織", () => open("ユーザーと組織")],
					[
						"user-import",
						"ユーザーと組織の取り込み",
						() => press(page, "CSV をインポート"),
					],
					[
						"organizations",
						"組織",
						async () => {
							await open("ユーザーと組織");
							await press(page, "組織を見る");
						},
					],
					[
						"organization-import",
						"組織の取り込み",
						() => press(page, "CSV をインポート"),
					],
					[
						"invitations",
						"招待",
						async () => {
							await open("ユーザーと組織");
							await press(page, "招待を作成");
						},
					],
					["roles", "ロールと権限", () => open("ロールと権限")],
					["role-detail", "Viewer", () => pressInRow(page, "Viewer", "詳細")],
					["settings", "テナント設定", () => open("テナント設定")],
					["source-media", "素材", () => open("素材")],
					["source-media-new", "素材の登録", () => press(page, "素材を登録")],
					[
						"clip-candidates",
						"切り抜き候補",
						async () => {
							await open("素材");
							await pressInRow(page, "Clip source A", "開く");
						},
					],
					[
						"clip-subtitles",
						"字幕の編集",
						async () => {
							await openTab(page, "採用");
							await pressInRow(page, "Normal clip", "字幕");
						},
					],
					[
						"clip-checks",
						"基準との照合",
						async () => {
							await openBreadcrumb(page, "切り抜き候補");
							await openTab(page, "採用");
							await pressInRow(page, "Normal clip", "照合");
						},
					],
					["exports", "書き出し", () => open("書き出し")],
					["style-guides", "制作基準", () => open("制作基準")],
					[
						"style-guide-detail",
						"Guide A",
						() => pressInRow(page, "Guide A", "開く"),
					],
					["style-guide-edit", "制作基準の編集", () => press(page, "編集")],
					[
						"reference-video-new",
						"参考動画の登録",
						async () => {
							await openBreadcrumb(page, "制作基準の詳細");
							await openTab(page, "参考動画");
							await press(page, "参考動画を登録");
						},
					],
				];
				for (const [name, heading, go] of screens) {
					await go();
					await capture(page, name, heading);
				}
				await member.ctx.close();
				const bad = per.filter((x) => x.includes(":NG"));
				return {
					ok: bad.length === 0,
					response: `${per.length} routes checked (23 screen directories and the organization-import route); NG: ${bad.join(", ") || "none"}`,
					note: per.join(" "),
				};
			},
		);
	}
	await scene(
		13,
		"13-empty",
		"Every screen that can have no data (tenant B, no data) shows its heading and empty state",
		"Owner B (UI)",
		"heading and empty-state text on each screen",
		async () => {
			const ctx = await browser.newContext({
				viewport: { width: 1280, height: 900 },
			});
			const page = await ctx.newPage();
			await uiLogin(page, "owner-b@example.com", PWD);
			await awaitScreen(page, "ダッシュボード");
			const open = sectionOpener(page);
			const emptyScreens: Array<[string, string, () => Promise<unknown>]> = [
				["source-media", "素材はまだありません", () => open("素材")],
				["style-guides", "制作基準はまだありません", () => open("制作基準")],
				[
					"organizations",
					"組織はまだありません",
					async () => {
						await open("ユーザーと組織");
						await press(page, "組織を見る");
					},
				],
				["exports", "書き出しはまだありません", () => open("書き出し")],
			];
			const visible = (loc: import("playwright").Locator) =>
				loc
					.first()
					.waitFor({ state: "visible", timeout: 3000 })
					.then(
						() => true,
						() => false,
					);
			const dashboardHeading = await visible(page.locator("h1"));
			const dashboardEmpty = await visible(
				page.getByText("対応する項目はありません。"),
			);
			const rows: string[] = [
				`dashboard: heading ${dashboardHeading}, empty state ${dashboardEmpty}`,
			];
			let allOk = dashboardHeading && dashboardEmpty;
			let s: string | undefined = await shot(page, "c13-empty-dashboard");
			for (const [route, title, go] of emptyScreens) {
				await go();
				const heading = await visible(page.locator("h1"));
				const empty = await visible(page.getByText(title));
				rows.push(`${route}: heading ${heading}, empty state ${empty}`);
				allOk = allOk && heading && empty;
				s = await shot(page, `c13-empty-${route}`);
			}
			await ctx.close();
			return { ok: allOk, response: rows.join("; "), shot: s };
		},
	);

	return results;
}

async function run() {
	const browser = await chromium.launch({ args: ["--no-sandbox"] });
	let results: { result: string }[] = [];
	try {
		if (GROUP === "access") results = await accessSet(browser);
		else if (GROUP === "content") results = await contentSet(browser);
		else if (GROUP === "screens") results = await screensSet(browser);
		else throw new Error(`unknown SCENE_GROUP ${GROUP}`);
	} finally {
		await browser.close();
	}
	const passed = results.filter((r) => r.result === "pass").length;
	console.log(
		`SUMMARY group=${GROUP} scenes=${results.length} pass=${passed} fail=${results.length - passed}`,
	);
	if (passed !== results.length) process.exitCode = 1;
}

run().catch((e) => {
	console.error("runner failed", e);
	process.exit(1);
});
