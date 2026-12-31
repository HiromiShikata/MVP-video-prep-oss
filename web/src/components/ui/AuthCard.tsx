import { Film } from "lucide-react";
import type { ReactNode } from "react";

export type AuthCardProps = {
	productName: string;
	title: string;
	action?: ReactNode;
	children: ReactNode;
};

/** The centered layout of the screens shown before sign-in. */
export function AuthCard({
	productName,
	title,
	action,
	children,
}: AuthCardProps) {
	return (
		<div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4">
			<div className="flex flex-col items-center gap-2">
				<span className="flex size-12 items-center justify-center rounded-lg bg-foreground text-background">
					<Film aria-hidden="true" size={20} />
				</span>
				<span className="text-xl font-bold text-foreground">{productName}</span>
			</div>
			<section
				className={`flex w-full max-w-md flex-col gap-4 rounded-lg border border-border bg-background p-6 ${action === undefined ? "" : "pb-24 md:pb-6"}`}
			>
				<div className="flex items-center justify-between gap-3">
					<h1 className="text-xl font-bold text-foreground">{title}</h1>
					{action === undefined ? null : (
						<div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background p-4 md:static md:border-0 md:bg-transparent md:p-0">
							{action}
						</div>
					)}
				</div>
				{children}
			</section>
		</div>
	);
}
