import type { KeyboardEvent } from "react";

export type TabItem = {
	key: string;
	label: string;
};

export type TabsProps = {
	label: string;
	items: ReadonlyArray<TabItem>;
	selectedKey: string;
	onSelect: (key: string) => void;
};

/**
 * Arrow keys move the selection between tabs, and Home and End jump to the
 * first and last tab, following the WAI-ARIA tabs pattern.
 */
export const nextTabKey = (
	items: ReadonlyArray<TabItem>,
	selectedKey: string,
	key: string,
): string | null => {
	if (items.length === 0) {
		return null;
	}
	const index = items.findIndex((item) => item.key === selectedKey);
	const last = items.length - 1;
	if (key === "Home") {
		return items[0]?.key ?? null;
	}
	if (key === "End") {
		return items[last]?.key ?? null;
	}
	if (key === "ArrowRight") {
		return items[index === last ? 0 : index + 1]?.key ?? null;
	}
	if (key === "ArrowLeft") {
		return items[index <= 0 ? last : index - 1]?.key ?? null;
	}
	return null;
};

export function Tabs({ label, items, selectedKey, onSelect }: TabsProps) {
	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
		const nextKey = nextTabKey(items, selectedKey, event.key);
		if (nextKey !== null) {
			event.preventDefault();
			onSelect(nextKey);
		}
	};
	return (
		<div
			role="tablist"
			aria-label={label}
			className="flex gap-1 border-b border-border"
		>
			{items.map((item) => {
				const isSelected = item.key === selectedKey;
				return (
					<button
						key={item.key}
						type="button"
						role="tab"
						id={`tab-${item.key}`}
						aria-selected={isSelected}
						aria-controls={`panel-${item.key}`}
						tabIndex={isSelected ? 0 : -1}
						className={`min-h-10 border-b-2 px-4 text-base ${isSelected ? "border-primary font-bold text-foreground" : "border-transparent text-muted-foreground hover:bg-muted"}`}
						onClick={() => onSelect(item.key)}
						onKeyDown={handleKeyDown}
					>
						{item.label}
					</button>
				);
			})}
		</div>
	);
}
