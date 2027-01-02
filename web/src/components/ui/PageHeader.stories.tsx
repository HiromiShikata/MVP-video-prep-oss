import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { PageHeader } from "./PageHeader";

const meta = {
	title: "Components/Ui/PageHeader",
	component: PageHeader,
	args: {
		breadcrumbs: [
			{ label: "テナント", href: "/tenants" },
			{ label: "テナントを作成" },
		],
		title: "テナントを作成",
	},
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithAction: Story = {
	args: { action: <Button>テナントを作成</Button> },
};
export const WithoutBreadcrumb: Story = {
	args: { breadcrumbs: [], title: "プロフィール" },
};
