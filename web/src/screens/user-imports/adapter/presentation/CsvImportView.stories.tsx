import type { Meta, StoryObj } from "@storybook/react-vite";
import { csvColumnStatusesOf, csvTemplateHrefOf } from "../../domain/csvImport";
import { CsvImportView } from "./CsvImportView";

const meta = {
	title: "Screens/UserImports/CsvImportView",
	component: CsvImportView,
	args: {
		kind: "users",
		parentHref: "/tenants/example/users",
		templateHref: csvTemplateHrefOf("users"),
		fileName: null,
		columnStatuses: csvColumnStatusesOf("users", null),
		result: { status: "none" },
		canImport: true,
		isBusy: false,
		roleOptions: null,
		roleId: null,
		onSelectFile: () => {},
		onSelectRole: () => {},
		onCheck: () => {},
		onRegister: () => {},
	},
} satisfies Meta<typeof CsvImportView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoFile: Story = {};
export const ChooseRole: Story = {
	args: {
		roleOptions: [
			{ id: "role-reviewer", name: "Example reviewer" },
			{ id: "role-member", name: "Example member" },
		],
		fileName: "members.csv",
		columnStatuses: csvColumnStatusesOf(
			"users",
			"email,name,organizationName\n",
		),
	},
};
export const FileChosen: Story = {
	args: {
		fileName: "members.csv",
		columnStatuses: csvColumnStatusesOf(
			"users",
			"email,name,organizationName\n",
		),
	},
};
export const CheckFailedRows: Story = {
	args: {
		fileName: "members.csv",
		columnStatuses: csvColumnStatusesOf("users", "email,name\n"),
		result: {
			status: "invalid",
			rows: [
				{ rowNumber: 2, reason: "email_invalid" },
				{ rowNumber: 5, reason: "display_language_invalid" },
			],
		},
	},
};
export const CheckValid: Story = {
	args: {
		fileName: "members.csv",
		columnStatuses: csvColumnStatusesOf(
			"users",
			"email,name,organizationName\n",
		),
		result: { status: "valid", rowCount: 3 },
	},
};
export const Registered: Story = {
	args: {
		fileName: "members.csv",
		result: { status: "registered", rowCount: 3 },
	},
};
export const RegisteredWithInvitationLinks: Story = {
	args: {
		kind: "users",
		result: {
			status: "registered",
			rowCount: 2,
			invitations: [
				{
					id: "i1",
					email: "member-a@example.com",
					acceptUrl: "https://example.test/invitations/accept?token=t1",
				},
				{
					id: "i2",
					email: "member-b@example.com",
					acceptUrl: "https://example.test/invitations/accept?token=t2",
				},
			],
		},
	},
};
export const OrganizationsKind: Story = {
	args: {
		kind: "organizations",
		parentHref: "/tenants/example/organizations",
		templateHref: csvTemplateHrefOf("organizations"),
		columnStatuses: csvColumnStatusesOf("organizations", null),
	},
};
export const ReadOnly: Story = {
	args: { canImport: false },
};
