import {
	ChevronRight,
	CircleAlert,
	Download,
	Scissors,
	XCircle,
} from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { PageHeader } from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import type {
	DashboardCard,
	DashboardCardKey,
} from "../../domain/dashboardCard";

export type DashboardCardView = DashboardCard & { href: string };

export type DashboardViewProps = {
	state: ResourceState<ReadonlyArray<DashboardCardView>>;
	onRetry: () => void;
};

const cardIcon: Record<DashboardCardKey, typeof Scissors> = {
	clipCandidates: Scissors,
	fixChecks: CircleAlert,
	failedSourceMedia: XCircle,
	failedExports: Download,
};

export function DashboardView({ state, onRetry }: DashboardViewProps) {
	const header = <PageHeader breadcrumbs={[]} title="ダッシュボード" />;
	if (state.status === "loading") {
		return (
			<div className="flex flex-col gap-6">
				{header}
				<LoadingState />
			</div>
		);
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				{header}
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	const hasItems = state.data.some((card) => card.count > 0);
	return (
		<div className="flex flex-col gap-6">
			{header}
			<section className="flex flex-col gap-4">
				<h2 className="text-xl font-bold text-foreground">今すぐ対応</h2>
				{hasItems ? null : <EmptyState title="対応する項目はありません。" />}
				{hasItems ? (
					<ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
						{state.data.map((card) => {
							const Icon = cardIcon[card.key];
							return (
								<li key={card.key}>
									<a
										href={card.href}
										className="flex h-full flex-col gap-3 rounded-lg border border-border bg-background p-4 hover:bg-muted"
									>
										<span className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
											<Icon aria-hidden="true" size={16} />
											{card.title}
										</span>
										<span className="text-4xl font-bold tabular-nums text-foreground">
											{card.count}
										</span>
										<span className="mt-auto flex items-center justify-between text-sm text-muted-foreground">
											{card.linkLabel}
											<ChevronRight aria-hidden="true" size={16} />
										</span>
									</a>
								</li>
							);
						})}
					</ul>
				) : null}
			</section>
		</div>
	);
}
