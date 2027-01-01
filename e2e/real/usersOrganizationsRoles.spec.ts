import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	newBrowserContext,
	shot,
	uniqueSuffix,
	waitForScreenLoaded,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

const csvFile = (lines: string[]): string => {
	const dir = mkdtempSync(join(tmpdir(), "stylecut-e2e-csv-"));
	const file = join(dir, "import.csv");
	writeFileSync(file, `${lines.join("\n")}\n`);
	return file;
};

test("Owner imports organizations and users, creates a role, invites a member and stops the member", async ({
	browser,
}) => {
	test.setTimeout(600_000);
	const fixture = await createTenantWithOwner(browser, "Users");
	const owner = fixture.ownerPage;
	const suffix = uniqueSuffix();
	const memberName = `Example Member ${suffix}`;
	const memberEmail = `member-${suffix}@example.com`;

	// Organizations, from a CSV file on the import screen.
	await owner.goto(`${fixture.tenantBase}/organizations`);
	await expect(owner.getByText("組織はまだありません")).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/organizations/imports/new`);
	await owner
		.getByLabel("ファイルを選ぶ")
		.setInputFiles(csvFile(["name", "Example Org A", "Example Org B"]));
	await owner.getByRole("button", { name: "検証", exact: true }).click();
	await expect(owner.getByText("2 行を検証しました。")).toBeVisible();
	await owner.getByRole("button", { name: "取り込む", exact: true }).click();
	await expect(owner.getByText("2 行を登録しました。")).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/organizations`);
	await expect(
		owner.getByRole("cell", { name: "Example Org A" }),
	).toBeVisible();

	// A role, created from the roles list.
	await owner.goto(`${fixture.tenantBase}/roles`);
	await owner.getByRole("button", { name: "+ ロールを作成" }).click();
	await owner.locator("#role-name").fill("Example reviewer");
	await owner
		.getByRole("dialog")
		.getByRole("button", { name: "作成", exact: true })
		.click();
	await expect(
		owner.getByRole("heading", { level: 1, name: "Example reviewer" }),
	).toBeVisible();

	// Users, from a CSV file on the user import screen.
	await owner.goto(`${fixture.tenantBase}/users/imports/new`);
	await owner
		.getByLabel("ロール", { exact: true })
		.selectOption({ label: "Example reviewer" });
	await owner
		.getByLabel("ファイルを選ぶ")
		.setInputFiles(
			csvFile([
				"email,name,displayLanguage,organizationName",
				`${memberEmail},${memberName},ja,Example Org A`,
			]),
		);
	await owner.getByRole("button", { name: "検証", exact: true }).click();
	await expect(owner.getByText("1 行を検証しました。")).toBeVisible();
	await owner.getByRole("button", { name: "取り込む", exact: true }).click();
	await expect(owner.getByText("1 行を登録しました。")).toBeVisible();
	// The import invites the users it registers: an unused invitation to the organization.
	await owner.goto(`${fixture.tenantBase}/invitations`);
	await expect(
		owner
			.getByRole("row")
			.filter({ hasText: "Example Org A" })
			.filter({ hasText: "未使用" }),
	).toHaveCount(1);

	// An invitation for a second member, with the role just created.
	const inviteeEmail = `invitee-${suffix}@example.com`;
	const inviteePassword = `invitee-${suffix}-pw`;
	await owner.getByRole("button", { name: "招待を作成" }).first().click();
	await owner.getByLabel("メールアドレス").fill(inviteeEmail);
	await owner.getByLabel("ロール").selectOption({ label: "Example reviewer" });
	await owner.getByRole("button", { name: "招待リンクを作成" }).click();
	await expect(owner.getByText("1 回だけ使える")).toBeVisible();
	await shot(owner, "e2e-invitation-link");
	const inviteUrl = await owner
		.getByRole("dialog")
		.locator("p")
		.filter({ hasText: "/invitations/accept?token=" })
		.first()
		.textContent();
	await owner.getByRole("button", { name: "閉じる" }).click();
	await expect(
		owner
			.getByRole("row")
			.filter({ hasText: "Example reviewer" })
			.filter({ hasText: "未使用" }),
	).toHaveCount(2);

	// The invitee accepts the link in a browser of their own, and becomes a member.
	const inviteeContext = await newBrowserContext(browser);
	const invitee = await inviteeContext.newPage();
	const invite = new URL(
		inviteUrl ?? "",
		`http://127.0.0.1:${process.env.REAL_SERVER_PORT ?? 8787}`,
	);
	await invitee.goto(invite.pathname + invite.search);
	await invitee.getByLabel("名前").fill("Example Invitee");
	await invitee.locator("#invitation-password").fill(inviteePassword);
	await invitee.getByLabel("パスワード（確認）").fill(inviteePassword);
	await invitee.getByRole("button", { name: "登録" }).click();
	await invitee.waitForURL((url) => url.pathname === fixture.tenantBase);
	await inviteeContext.close();

	// Stopping the new member takes effect in the list.
	await owner.goto(`${fixture.tenantBase}/users`);
	await waitForScreenLoaded(owner);
	const memberRow = owner
		.getByRole("row")
		.filter({ hasText: "Example Invitee" });
	await expect(memberRow).toBeVisible();
	await memberRow.getByRole("button", { name: "停止", exact: true }).click();
	await owner
		.getByRole("dialog")
		.getByRole("button", { name: "停止する" })
		.click();
	await expect(memberRow.getByText("停止中")).toBeVisible();
	await fixture.ownerContext.close();
});
