import type { Meta, StoryObj } from "@storybook/react-vite";
import { StyleGuideListView } from "./StyleGuideListView";

const styleGuides = [
	{
		id: "g1",
		tenantId: "t1",
		name: "Example style guide A",
		updatedAt: "2026-12-30T09:00:00Z",
	},
	{
		id: "g2",
		tenantId: "t1",
		name: "Example style guide B",
		updatedAt: "2026-12-31T01:15:00Z",
	},
];

const closedCreate = {
	isOpen: false,
	name: "",
	nameError: null,
	isSaving: false,
	failureMessage: null,
};

const meta = {
	title: "Screens/StyleGuides/StyleGuideListView",
	component: StyleGuideListView,
	args: {
		canCreate: true,
		state: { status: "loaded", data: styleGuides },
		onRetry: () => {},
		create: closedCreate,
		onOpenCreate: () => {},
		onCloseCreate: () => {},
		onChangeCreateName: () => {},
		onSubmitCreate: () => {},
		onOpenStyleGuide: () => {},
	},
} satisfies Meta<typeof StyleGuideListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const Empty: Story = { args: { state: { status: "loaded", data: [] } } };
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "制作基準を読み込めませんでした。" },
	},
};
export const CreateDialogOpen: Story = {
	args: {
		create: { ...closedCreate, isOpen: true, name: "Example style guide C" },
	},
};
export const CreateDialogNameError: Story = {
	args: {
		create: {
			...closedCreate,
			isOpen: true,
			nameError: "名前を入力してください。",
		},
	},
};
export const CreateDialogFailed: Story = {
	args: {
		create: {
			...closedCreate,
			isOpen: true,
			name: "Example style guide C",
			failureMessage:
				"制作基準を作成できませんでした。もう一度お試しください。",
		},
	},
};
