import type { Meta, StoryObj } from "@storybook/react-vite";
import { NO_TENANT_SETTINGS_ERRORS } from "../../domain/tenantSettingsInput";
import {
	TenantSettingsView,
	type TenantSettingsEditorView,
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

const meta = {
	title: "Screens/TenantSettings/TenantSettingsView",
	component: TenantSettingsView,
	args: {
		state: { status: "loaded", data: editor },
		onRetry: noop,
	},
} satisfies Meta<typeof TenantSettingsView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Editable: Story = {};
export const ReadOnly: Story = {
	args: { state: { status: "loaded", data: { ...editor, canEdit: false } } },
};
export const ValidationErrors: Story = {
	args: {
		state: {
			status: "loaded",
			data: {
				...editor,
				input: { name: "", sourceMediaRetentionDays: "0" },
				errors: {
					name: "テナント名を入力してください。",
					sourceMediaRetentionDays:
						"保存期間は 1 から 9999 までの整数で入力してください。",
				},
			},
		},
	},
};
export const Saved: Story = {
	args: {
		state: {
			status: "loaded",
			data: { ...editor, savedMessage: "保存しました。" },
		},
	},
};
export const SaveFailed: Story = {
	args: {
		state: {
			status: "loaded",
			data: { ...editor, saveErrorMessage: "保存できませんでした。" },
		},
	},
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const Failed: Story = {
	args: {
		state: {
			status: "failed",
			message: "テナント設定を読み込めませんでした。",
		},
	},
};
