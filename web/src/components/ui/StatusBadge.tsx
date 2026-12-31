import { CheckCircle2, CircleAlert, Clock, Minus, XCircle } from "lucide-react";

export type StatusTone = "success" | "pending" | "fix" | "danger" | "neutral";

export type StatusBadgeProps = {
	tone: StatusTone;
	label: string;
};

const toneClassName: Record<StatusTone, string> = {
	success: "bg-success-background text-success",
	pending: "bg-pending-background text-pending",
	fix: "bg-fix text-fix-foreground",
	danger: "bg-danger-background text-danger",
	neutral: "bg-muted text-muted-foreground",
};

const toneIcon = {
	success: CheckCircle2,
	pending: Clock,
	fix: CircleAlert,
	danger: XCircle,
	neutral: Minus,
} satisfies Record<StatusTone, typeof CheckCircle2>;

export function StatusBadge({ tone, label }: StatusBadgeProps) {
	const Icon = toneIcon[tone];
	return (
		<span
			className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-bold ${toneClassName[tone]}`}
		>
			<Icon aria-hidden="true" size={16} />
			{label}
		</span>
	);
}
