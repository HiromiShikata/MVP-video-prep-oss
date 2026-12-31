export type SelectOption = {
	value: string;
	label: string;
};

export type SelectFieldProps = {
	id: string;
	label: string;
	value: string;
	options: ReadonlyArray<SelectOption>;
	onChange: (value: string) => void;
	disabled?: boolean;
};

export function SelectField({
	id,
	label,
	value,
	options,
	onChange,
	disabled = false,
}: SelectFieldProps) {
	return (
		<div className="flex flex-col gap-1">
			<label htmlFor={id} className="text-sm font-bold text-foreground">
				{label}
			</label>
			<select
				id={id}
				name={id}
				value={value}
				disabled={disabled}
				className="min-h-10 w-full rounded-md border border-border bg-background px-3 text-base text-foreground disabled:opacity-60"
				onChange={(event) => onChange(event.target.value)}
			>
				{options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</div>
	);
}
