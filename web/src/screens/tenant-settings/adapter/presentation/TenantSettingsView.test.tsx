import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	NO_TENANT_SETTINGS_ERRORS,
	RETENTION_DAYS_INVALID_MESSAGE,
} from "../../domain/tenantSettingsInput";
import {
	TenantSettingsView,
	type TenantSettingsEditorView,
	type TenantSettingsViewProps,
} from "./TenantSettingsView";

const noop = () => {};

const editor: TenantSettingsEditorView = {
	input: { name: "Example Tenant", sourceMediaRetentionDays: "30" },
	errors: NO_TENANT_SETTINGS_ERRORS,
	canEdit: true,
	isSaving: false,
	saveErrorMessage: null,
	savedMessage: null,
	onChangeName: noop,
	onChangeRetention: noop,
	onSave: noop,
};

const withEditor = (
	overrides: Partial<TenantSettingsEditorView>,
): TenantSettingsViewProps => ({
	state: { status: "loaded", data: { ...editor, ...overrides } },
	onRetry: noop,
});

describe("TenantSettingsView", () => {
	it.each<{
		name: string;
		props: TenantSettingsViewProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "editable: shows the name, the retention in days, the fixed learning-use status and save",
			props: withEditor({}),
			contains: [
				'for="tenant-settings-name"',
				'value="Example Tenant"',
				"素材の保存期間（日）",
				'value="30"',
				"学習への利用",
				"無効",
				">保存<",
			],
			absent: ['role="alert"'],
		},
		{
			name: "without edit permission the fields are read-only and there is no save action",
			props: withEditor({ canEdit: false }),
			contains: ["readOnly", "Example Tenant", "無効"],
			absent: [">保存<"],
		},
		{
			name: "a retention error is linked to its field",
			props: withEditor({
				input: { name: "Example Tenant", sourceMediaRetentionDays: "0" },
				errors: {
					name: null,
					sourceMediaRetentionDays: RETENTION_DAYS_INVALID_MESSAGE,
				},
			}),
			contains: [
				'aria-describedby="tenant-settings-retention-error"',
				RETENTION_DAYS_INVALID_MESSAGE,
			],
			absent: [],
		},
		{
			name: "saving disables the save action",
			props: withEditor({ isSaving: true }),
			contains: ["保存中", "disabled"],
			absent: [],
		},
		{
			name: "a saved change is confirmed in a status region",
			props: withEditor({ savedMessage: "保存しました。" }),
			contains: ['role="status"', "保存しました。"],
			absent: [],
		},
		{
			name: "a failed save shows its message as an alert",
			props: withEditor({ saveErrorMessage: "保存できませんでした。" }),
			contains: ['role="alert"', "保存できませんでした。"],
			absent: [],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" }, onRetry: noop },
			contains: ['role="status"'],
			absent: ["テナント名"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: {
				state: { status: "failed", message: "読み込めません" },
				onRetry: noop,
			},
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["テナント名"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(<TenantSettingsView {...props} />);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
