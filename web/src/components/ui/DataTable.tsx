import type { ReactNode } from "react";

export type DataTableColumn<Row> = {
	key: string;
	header: string;
	render: (row: Row) => ReactNode;
	align?: "start" | "end";
};

export type DataTableProps<Row> = {
	caption: string;
	columns: ReadonlyArray<DataTableColumn<Row>>;
	rows: ReadonlyArray<Row>;
	getRowKey: (row: Row) => string;
	emptyState: ReactNode;
};

/**
 * On a narrow screen each row becomes a card: the first column is the title
 * line and the remaining columns are listed one per line, as the design
 * specifies. The table is shown from the medium breakpoint upward.
 */
export function DataTable<Row>({
	caption,
	columns,
	rows,
	getRowKey,
	emptyState,
}: DataTableProps<Row>) {
	if (rows.length === 0) {
		return (
			<div className="rounded-lg border border-border bg-background">
				{emptyState}
			</div>
		);
	}
	const [titleColumn, ...detailColumns] = columns;
	return (
		<div>
			<table className="hidden w-full border-collapse text-left md:table">
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr className="border-b border-border">
						{columns.map((column) => (
							<th
								key={column.key}
								scope="col"
								className={`px-4 py-3 text-sm font-bold text-muted-foreground ${column.align === "end" ? "text-right" : "text-left"}`}
							>
								{column.header}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={getRowKey(row)} className="border-b border-border">
							{columns.map((column) => (
								<td
									key={column.key}
									className={`px-4 py-3 text-base text-foreground ${column.align === "end" ? "text-right" : "text-left"}`}
								>
									{column.render(row)}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
			<ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
				{rows.map((row) => (
					<li
						key={getRowKey(row)}
						className="rounded-lg border border-border bg-background p-4"
					>
						{titleColumn === undefined ? null : (
							<div className="text-base font-bold text-foreground">
								{titleColumn.render(row)}
							</div>
						)}
						<dl className="mt-2 flex flex-col gap-1">
							{detailColumns.map((column) => (
								<div key={column.key} className="flex flex-col">
									<dt className="text-xs text-muted-foreground">
										{column.header}
									</dt>
									<dd className="text-sm text-foreground">
										{column.render(row)}
									</dd>
								</div>
							))}
						</dl>
					</li>
				))}
			</ul>
		</div>
	);
}
