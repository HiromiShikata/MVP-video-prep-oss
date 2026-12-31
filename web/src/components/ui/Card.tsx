import type { ReactNode } from "react";

export type CardProps = {
	title: string;
	children: ReactNode;
	footer?: ReactNode;
};

export function Card({ title, children, footer }: CardProps) {
	return (
		<section className="flex flex-col gap-4 rounded-lg border border-border bg-background p-6">
			<h2 className="text-xl font-bold text-foreground">{title}</h2>
			<div className="flex flex-col gap-4">{children}</div>
			{footer === undefined ? null : (
				<div className="flex justify-end">{footer}</div>
			)}
		</section>
	);
}
