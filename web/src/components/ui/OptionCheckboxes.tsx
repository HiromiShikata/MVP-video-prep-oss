export type OptionCheckboxItem = {
	id: string;
	name: string;
};

export type OptionCheckboxesProps = {
	legend: string;
	options: ReadonlyArray<OptionCheckboxItem>;
	selectedIds: ReadonlyArray<string>;
	onToggle: (id: string) => void;
	emptyMessage: string;
	disabled?: boolean;
};

/** A labelled group of checkboxes, one per option. */
export function OptionCheckboxes({
	legend,
	options,
	selectedIds,
	onToggle,
	emptyMessage,
	disabled = false,
}: OptionCheckboxesProps) {
	return (
		<fieldset className="flex flex-col gap-2">
			<legend className="text-sm font-bold text-foreground">{legend}</legend>
			{options.length === 0 ? (
				<p className="text-sm text-muted-foreground">{emptyMessage}</p>
			) : (
				<div className="flex flex-wrap gap-2">
					{options.map((option) => (
						<label
							key={option.id}
							className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background px-3 text-base text-foreground"
						>
							<input
								type="checkbox"
								checked={selectedIds.includes(option.id)}
								disabled={disabled}
								onChange={() => onToggle(option.id)}
							/>
							{option.name}
						</label>
					))}
				</div>
			)}
		</fieldset>
	);
}
