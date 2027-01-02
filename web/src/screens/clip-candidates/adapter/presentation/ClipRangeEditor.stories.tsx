import type { Meta, StoryObj } from "@storybook/react-vite";
import { ClipRangeEditor } from "./ClipRangeEditor";

const meta = {
	title: "Components/ClipCandidates/ClipRangeEditor",
	component: ClipRangeEditor,
	args: {
		candidateId: "c1",
		startSeconds: 120,
		endSeconds: 180,
		disabled: false,
		error: null,
		onCommit: () => {},
	},
} satisfies Meta<typeof ClipRangeEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = {
	args: { disabled: true },
};
