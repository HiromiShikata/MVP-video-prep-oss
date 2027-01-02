import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { AuthCard } from "./AuthCard";

const meta = {
	title: "Components/Ui/AuthCard",
	component: AuthCard,
	args: {
		productName: "StyleCut",
		title: "ログイン",
		children: "フォームの内容",
	},
} satisfies Meta<typeof AuthCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = {
	args: { action: <Button>登録</Button> },
};
