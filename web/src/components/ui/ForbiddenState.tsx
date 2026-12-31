import { LockKeyhole } from "lucide-react";

export type ForbiddenStateProps = {
	title: string;
};

/** Shown in place of a screen the signed-in member has no permission to view. */
export function ForbiddenState({ title }: ForbiddenStateProps) {
	return (
		<div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-background p-8 text-center">
			<LockKeyhole
				aria-hidden="true"
				size={32}
				className="text-muted-foreground"
			/>
			<h2 className="text-xl font-bold text-foreground">{title}</h2>
			<p className="text-base text-muted-foreground">
				この画面を使うには、Owner に権限の割り当てを依頼してください。
			</p>
		</div>
	);
}
