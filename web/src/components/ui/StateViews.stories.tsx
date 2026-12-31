import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";
import { EmptyState, ErrorState, LoadingState } from "./StateViews";

export const LoadingDefault: StoryObj<typeof LoadingState> = {
	render: () => <LoadingState />,
};

export const ErrorDefault: StoryObj<typeof ErrorState> = {
	render: () => (
		<ErrorState message="テナントを読み込めませんでした。" onRetry={() => {}} />
	),
};

export const EmptyDefault: StoryObj<typeof EmptyState> = {
	render: () => (
		<EmptyState
			title="まだ組織がありません"
			description="CSV を取り込むか、組織を作ってください。"
			action={<Button>組織を作成</Button>}
		/>
	),
};

const meta = {
	title: "Components/Ui/StateViews",
	component: LoadingState,
} satisfies Meta<typeof LoadingState>;

export default meta;
