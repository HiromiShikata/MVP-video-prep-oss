import type { Meta, StoryObj } from "@storybook/react-vite";
import { dashboardCards } from "../../domain/dashboardCard";
import { DashboardView } from "./DashboardView";

const cards = dashboardCards({
	proposedClipCandidateCount: 3,
	fixCheckCount: 2,
	failedSourceMediaCount: 1,
	failedExportCount: 0,
}).map((card) => ({ ...card, href: `/tenants/t1/${card.section}` }));

const meta = {
	title: "Screens/Dashboard/DashboardView",
	component: DashboardView,
	args: {
		state: { status: "loaded", data: cards },
		onRetry: () => {},
	},
} satisfies Meta<typeof DashboardView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const AllZero: Story = {
	args: {
		state: {
			status: "loaded",
			data: dashboardCards({
				proposedClipCandidateCount: 0,
				fixCheckCount: 0,
				failedSourceMediaCount: 0,
				failedExportCount: 0,
			}).map((card) => ({ ...card, href: `/tenants/t1/${card.section}` })),
		},
	},
};
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: {
			status: "failed",
			message: "ダッシュボードを読み込めませんでした。",
		},
	},
};
