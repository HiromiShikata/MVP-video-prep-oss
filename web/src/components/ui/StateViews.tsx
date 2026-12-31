import { AlertTriangle, Inbox, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button";

export type LoadingStateProps = {
	label?: string;
};

export function LoadingState({ label = "読み込み中です" }: LoadingStateProps) {
	return (
		<div
			role="status"
			className="flex items-center gap-2 p-6 text-base text-muted-foreground"
		>
			<LoaderCircle aria-hidden="true" size={20} className="animate-spin" />
			<span>{label}</span>
		</div>
	);
}

export type ErrorStateProps = {
	message: string;
	onRetry?: () => void;
};

export function ErrorState({ message, onRetry }: ErrorStateProps) {
	return (
		<div
			role="alert"
			className="flex flex-col gap-3 rounded-lg border border-danger bg-danger-background p-4"
		>
			<div className="flex items-center gap-2 text-base font-bold text-danger">
				<AlertTriangle aria-hidden="true" size={20} />
				<span>{message}</span>
			</div>
			{onRetry === undefined ? null : (
				<div>
					<Button variant="secondary" onClick={onRetry}>
						再読み込み
					</Button>
				</div>
			)}
		</div>
	);
}

export type EmptyStateProps = {
	title: string;
	description?: string;
	action?: ReactNode;
};

export function EmptyState({ title, description, action }: EmptyStateProps) {
	return (
		<div className="flex flex-col items-center gap-3 p-8 text-center">
			<Inbox aria-hidden="true" size={32} className="text-muted-foreground" />
			<h2 className="text-xl font-bold text-foreground">{title}</h2>
			{description === undefined ? null : (
				<p className="text-base text-muted-foreground">{description}</p>
			)}
			{action === undefined ? null : <div>{action}</div>}
		</div>
	);
}
