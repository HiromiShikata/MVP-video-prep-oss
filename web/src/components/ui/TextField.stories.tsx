import type { Meta, StoryObj } from "@storybook/react-vite";
import { TextField } from "./TextField";

const meta = {
	title: "Components/Ui/TextField",
	component: TextField,
	args: {
		id: "email",
		label: "メールアドレス",
		value: "",
		onChange: () => {},
	},
} satisfies Meta<typeof TextField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Required: Story = { args: { required: true } };
export const WithError: Story = {
	args: {
		value: "user@example",
		error: "メールアドレスの形式が正しくありません。",
	},
};
export const ReadOnly: Story = {
	args: { value: "company@example.com", readOnly: true },
};
