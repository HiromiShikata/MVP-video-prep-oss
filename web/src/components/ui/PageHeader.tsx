import type { ReactNode } from "react";

export type Breadcrumb = {
	label: string;
	href?: string;
};

export type PageHeaderProps = {
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	title: string;
	action?: ReactNode;
};

/**
 * The page's one primary action sits at the top right on a wide screen. On a
 * narrow screen it is pinned to the bottom of the viewport.
 */
export function PageHeader({ breadcrumbs, title, action }: PageHeaderProps) {
	return (
		<header className="flex flex-col gap-2">
			{breadcrumbs.length < 2 ? null : (
				<nav aria-label="パンくず">
					<ol className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
						{breadcrumbs.map((crumb, index) => (
							<li
								key={`${crumb.href ?? ""}|${crumb.label}`}
								className="flex items-center gap-2"
							>
								{index > 0 ? <span aria-hidden="true">›</span> : null}
								{crumb.href === undefined ? (
									<span
										aria-current={
											index === breadcrumbs.length - 1 ? "page" : undefined
										}
									>
										{crumb.label}
									</span>
								) : (
									<a href={crumb.href} className="hover:underline">
										{crumb.label}
									</a>
								)}
							</li>
						))}
					</ol>
				</nav>
			)}
			<div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
				<h1 className="text-2xl font-bold text-foreground">{title}</h1>
				{action === undefined ? null : (
					<div className="fixed inset-x-0 bottom-0 z-10 w-full border-t border-border bg-background p-4 md:static md:w-auto md:border-0 md:bg-transparent md:p-0">
						{action}
					</div>
				)}
			</div>
		</header>
	);
}
