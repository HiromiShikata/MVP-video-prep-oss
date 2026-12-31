import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

const meta = {
	title: "Components/Ui/Dialog",
	component: Dialog,
	args: {
		isOpen: true,
		title: "招待リンクを取り消しますか",
		onClose: () => {},
		children: "取り消した招待リンクは使えなくなります。",
		footer: (
			<>
				<Button variant="secondary">やめる</Button>
				<Button>取り消す</Button>
			</>
		),
	},
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {};
export const Closed: Story = { args: { isOpen: false } };
