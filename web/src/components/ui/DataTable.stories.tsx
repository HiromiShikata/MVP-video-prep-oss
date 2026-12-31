import type { Meta, StoryObj } from "@storybook/react-vite";
import { DataTable } from "./DataTable";
import { StatusBadge } from "./StatusBadge";

type ExampleRow = { id: string; name: string; status: "active" | "suspended" };

const rows: ReadonlyArray<ExampleRow> = [
	{ id: "1", name: "Example tenant A", status: "active" },
	{ id: "2", name: "Example tenant B", status: "suspended" },
];

const meta = {
	title: "Components/Ui/DataTable",
	component: DataTable<ExampleRow>,
	args: {
		caption: "テナント一覧",
		columns: [
			{ key: "name", header: "名前", render: (row) => row.name },
			{
				key: "status",
				header: "状態",
				render: (row) =>
					row.status === "active" ? (
						<StatusBadge tone="success" label="有効" />
					) : (
						<StatusBadge tone="neutral" label="停止中" />
					),
			},
		],
		rows,
		getRowKey: (row) => row.id,
		emptyState: null,
	},
} satisfies Meta<typeof DataTable<ExampleRow>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRows: Story = {};
export const Empty: Story = {
	args: {
		rows: [],
		emptyState: (
			<p className="p-6 text-base text-muted-foreground">
				テナントはまだありません。
			</p>
		),
	},
};
