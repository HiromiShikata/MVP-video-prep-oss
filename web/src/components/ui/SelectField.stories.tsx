import type { Meta, StoryObj } from "@storybook/react-vite";
import { SelectField } from "./SelectField";

const meta = {
	title: "Components/Ui/SelectField",
	component: SelectField,
	args: {
		id: "display-language",
		label: "表示言語",
		value: "ja",
		options: [
			{ value: "ja", label: "日本語" },
			{ value: "en", label: "English" },
		],
		onChange: () => {},
	},
} satisfies Meta<typeof SelectField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
