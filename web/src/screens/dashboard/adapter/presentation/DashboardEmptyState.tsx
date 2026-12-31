export function DashboardEmptyState() {
	return (
		<section className="flex flex-col gap-3">
			<h1 className="text-2xl font-bold text-foreground">ダッシュボード</h1>
			<div className="rounded-md border border-dashed border-border bg-muted p-6 text-base text-muted-foreground">
				対応する項目はありません。
			</div>
		</section>
	);
}
