import type { KeyboardEvent, ReactNode } from "react";

export type DialogProps = {
	isOpen: boolean;
	title: string;
	onClose: () => void;
	children: ReactNode;
	footer?: ReactNode;
};

/**
 * Escape closes the dialog. Focus starts on the first control the children
 * mark with autoFocus; the dialog itself has no hook so it stays presentational.
 */
export const shouldCloseOnKey = (key: string): boolean => key === "Escape";

export function Dialog({
	isOpen,
	title,
	onClose,
	children,
	footer,
}: DialogProps) {
	if (!isOpen) {
		return null;
	}
	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (shouldCloseOnKey(event.key)) {
			event.preventDefault();
			onClose();
		}
	};
	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4">
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby="dialog-title"
				className="w-full max-w-lg rounded-lg bg-background p-6"
				onKeyDown={handleKeyDown}
			>
				<h2 id="dialog-title" className="text-xl font-bold text-foreground">
					{title}
				</h2>
				<div className="mt-4 flex flex-col gap-4">{children}</div>
				{footer === undefined ? null : (
					<div className="mt-6 flex justify-end gap-2">{footer}</div>
				)}
			</div>
		</div>
	);
}
