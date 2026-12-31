import type { Meta, StoryObj } from "@storybook/react-vite";
import { ForbiddenState } from "./ForbiddenState";

const meta = {
	title: "Components/Ui/ForbiddenState",
	component: ForbiddenState,
	args: {
		title: "この画面を見る権限がありません",
	},
} satisfies Meta<typeof ForbiddenState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
