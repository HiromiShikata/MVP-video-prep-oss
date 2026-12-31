import type { Meta, StoryObj } from "@storybook/react-vite";
import { StatusBadge } from "./StatusBadge";

const meta = {
	title: "Components/Ui/StatusBadge",
	component: StatusBadge,
	args: { tone: "success", label: "有効" },
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Success: Story = {};
export const Pending: Story = { args: { tone: "pending", label: "確認待ち" } };
export const Fix: Story = { args: { tone: "fix", label: "直す" } };
export const Danger: Story = { args: { tone: "danger", label: "失敗" } };
export const Neutral: Story = { args: { tone: "neutral", label: "停止中" } };
