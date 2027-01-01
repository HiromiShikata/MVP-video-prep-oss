import type { Meta, StoryObj } from "@storybook/react-vite";
import { roleDraftsOf } from "../../domain/roleDraft";
import { RoleDetailView, type RoleEditorView } from "./RoleDetailView";

const noop = () => {};

const editable: RoleEditorView = {
	listHref: "/tenants/example/roles",
	roleName: "Editor",
	memberCount: 3,
	isFixed: false,
	canEdit: true,
	canDelete: true,
	name: "Editor",
	nameError: null,
	drafts: roleDraftsOf([
		{
			permissionCode: "style_guide",
			operations: ["view", "edit"],
			visibleScope: "organization",
		},
		{
			permissionCode: "role_permission",
			operations: ["view"],
			visibleScope: "tenant",
		},
	]),
	permissionErrors: {},
	isSaving: false,
	saveErrorMessage: null,
	isConfirmingDelete: false,
	isDeleting: false,
	deleteErrorMessage: null,
	onChangeName: noop,
	onToggleOperation: noop,
	onChangeScope: noop,
	onSave: noop,
	onRequestDelete: noop,
	onCancelDelete: noop,
	onConfirmDelete: noop,
	organizations: [],
	selectedOrganizationIds: [],
	organizationErrorMessage: null,
	onToggleOrganization: noop,
};

const meta = {
	title: "Screens/RoleDetail/RoleDetailView",
	component: RoleDetailView,
	args: {
		listHref: "/tenants/example/roles",
		state: { status: "loaded", data: editable },
		onRetry: noop,
	},
} satisfies Meta<typeof RoleDetailView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CustomRole: Story = {};
export const NoPermissionYet: Story = {
	args: {
		state: {
			status: "loaded",
			data: { ...editable, drafts: roleDraftsOf([]), name: "New role" },
		},
	},
};
export const ValidationErrors: Story = {
	args: {
		state: {
			status: "loaded",
			data: {
				...editable,
				name: "",
				nameError: "ロールの名前を入力してください。",
				permissionErrors: { style_guide: "見られる範囲を選んでください。" },
			},
		},
	},
};
export const SaveFailed: Story = {
	args: {
		state: {
			status: "loaded",
			data: { ...editable, saveErrorMessage: "保存できませんでした。" },
		},
	},
};
export const ConfirmDelete: Story = {
	args: {
		state: {
			status: "loaded",
			data: { ...editable, isConfirmingDelete: true },
		},
	},
};
export const FixedOwnerRole: Story = {
	args: {
		state: {
			status: "loaded",
			data: {
				...editable,
				roleName: "Owner",
				name: "Owner",
				isFixed: true,
				canEdit: false,
				canDelete: false,
			},
		},
	},
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "ロールを読み込めませんでした。" },
	},
};
