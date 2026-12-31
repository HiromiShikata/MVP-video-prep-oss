import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DataTable, type DataTableColumn } from "./DataTable";

type Row = { id: string; name: string };

const columns: ReadonlyArray<DataTableColumn<Row>> = [
	{ key: "name", header: "名前", render: (row) => row.name },
	{ key: "action", header: "操作", align: "end", render: () => "切り替え" },
];

describe("DataTable", () => {
	it("renders the rows as a table with a caption and column headers", () => {
		const markup = renderToStaticMarkup(
			<DataTable
				caption="テナント一覧"
				columns={columns}
				rows={[{ id: "1", name: "Example" }]}
				getRowKey={(row) => row.id}
				emptyState={null}
			/>,
		);
		expect(markup).toContain("<caption");
		expect(markup).toContain("テナント一覧");
		expect(markup).toContain('scope="col"');
		expect(markup).toContain("Example");
		expect(markup).toContain("text-right");
	});

	it("shows the empty state and no table when there are no rows", () => {
		const markup = renderToStaticMarkup(
			<DataTable
				caption="テナント一覧"
				columns={columns}
				rows={[]}
				getRowKey={(row) => row.id}
				emptyState={<p>まだありません</p>}
			/>,
		);
		expect(markup).toContain("まだありません");
		expect(markup).not.toContain("<table");
	});

	it("does not show an operation heading when every row has no operation", () => {
		const markup = renderToStaticMarkup(
			<DataTable
				caption="テナント一覧"
				columns={[
					...columns,
					{ key: "action", header: "操作", render: () => null },
				]}
				rows={[{ id: "1", name: "Example" }]}
				getRowKey={(row) => row.id}
				emptyState={null}
			/>,
		);
		expect(markup).not.toContain(">操作<");
	});
});
