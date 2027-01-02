import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantCreateView } from "./TenantCreateView";

const meta = {
	title: "Screens/TenantCreate/TenantCreateView",
	component: TenantCreateView,
	args: {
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
	},
} satisfies Meta<typeof TenantCreateView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Input: Story = {};
export const InputWithErrors: Story = {
	args: {
		input: {
			name: "",
			ownerEmail: "owner@example",
			sourceMediaRetentionDays: "90",
		},
		errors: {
			name: "テナント名を入力してください。",
			ownerEmail: "メールアドレスの形式が正しくありません。",
			sourceMediaRetentionDays: null,
		},
	},
};
export const Confirm: Story = {
	args: {
		stage: "confirm",
		input: {
			name: "Example Tenant",
			ownerEmail: "owner@example.com",
			sourceMediaRetentionDays: "90",
		},
	},
};
export const Created: Story = {
	args: {
		stage: "created",
		created: {
			tenantId: "t1",
			tenantName: "Example Tenant",
			ownerEmail: "owner@example.com",
			inviteUrl: "https://example.com/invitations/accept?token=example",
			expiresLabel: "2027-01-10 09:00",
		},
	},
};
