import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Card } from "./Card";

const meta = {
	title: "Components/Ui/Card",
	component: Card,
	args: { title: "基本", children: "表示名と表示言語を変更できます。" },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithFooter: Story = {
	args: { footer: <Button>保存</Button> },
};
