import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	TenantCreateView,
	type TenantCreateViewProps,
} from "./TenantCreateView";

const baseProps: TenantCreateViewProps = {
	stage: "input",
	input: { name: "", ownerEmail: "", sourceMediaRetentionDays: "90" },
	errors: { name: null, ownerEmail: null, sourceMediaRetentionDays: null },
	onChangeName: () => {},
	onChangeOwnerEmail: () => {},
	onChangeSourceMediaRetentionDays: () => undefined,
	onReview: () => {},
	onBack: () => {},
	onCreate: () => {},
	isCreating: false,
	createErrorMessage: null,
	created: null,
	onCopyLink: () => {},
	onOpenTenant: () => {},
};

const created = {
	tenantId: "t1",
	tenantName: "Example Tenant",
	ownerEmail: "owner@example.com",
	inviteUrl: "https://example.com/invitations/accept?token=example",
	expiresLabel: "2027-01-10 09:00",
};

describe("TenantCreateView", () => {
	it.each<{
		name: string;
		props: Partial<TenantCreateViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "input stage labels both fields as required",
			props: {},
			contains: [
				'for="tenant-name"',
				'for="owner-email"',
				"確認へ進む",
				">テナントの情報<",
			],
			absent: ["リンクをコピー", 'role="alert"'],
		},
		{
			name: "input errors are linked to their fields",
			props: {
				errors: {
					name: "テナント名を入力してください。",
					ownerEmail: null,
					sourceMediaRetentionDays: null,
				},
			},
			contains: [
				'aria-describedby="tenant-name-error"',
				"テナント名を入力してください。",
			],
			absent: [],
		},
		{
			name: "confirm stage shows the values and the create action",
			props: {
				stage: "confirm",
				input: {
					name: "Example Tenant",
					ownerEmail: "owner@example.com",
					sourceMediaRetentionDays: "90",
				},
			},
			contains: [
				"作成の確認",
				"Example Tenant",
				"owner@example.com",
				"テナントを作成",
				">戻る<",
			],
			absent: ['for="tenant-name"'],
		},
		{
			name: "creating disables the action",
			props: { stage: "confirm", isCreating: true },
			contains: ["作成中", "disabled"],
			absent: [],
		},
		{
			name: "a creation failure is shown as an alert",
			props: { stage: "confirm", createErrorMessage: "作成できませんでした。" },
			contains: ['role="alert"', "作成できませんでした。"],
			absent: [],
		},
		{
			name: "created stage shows the one-time link with copy and open actions",
			props: { stage: "created", created },
			contains: [
				"Owner の招待",
				"招待リンク",
				"https://example.com/invitations/accept?token=example",
				"2027-01-10 09:00",
				"リンクをコピー",
				"テナントを開く",
				"二度と表示されません",
			],
			absent: ['for="tenant-name"'],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<TenantCreateView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("names the retention period 素材の保存期間（日）, as the settings screen does", () => {
		const markup = renderToStaticMarkup(<TenantCreateView {...baseProps} />);
		expect(markup).toContain("素材の保存期間（日）");
		expect(markup).not.toContain("素材の保持日数");
	});
});
