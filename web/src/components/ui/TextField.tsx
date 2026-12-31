export type TextFieldProps = {
	id: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
	type?: "text" | "email" | "password";
	autoComplete?: string;
	required?: boolean;
	disabled?: boolean;
	readOnly?: boolean;
	error?: string | null;
};

const inputClassName = (hasError: boolean, readOnly: boolean) =>
	`min-h-10 w-full rounded-md border px-3 text-base text-foreground ${hasError ? "border-danger" : "border-border"} ${readOnly ? "bg-muted" : "bg-background"} disabled:opacity-60`;

export function TextField({
	id,
	label,
	value,
	onChange,
	type = "text",
	autoComplete,
	required = false,
	disabled = false,
	readOnly = false,
	error = null,
}: TextFieldProps) {
	const errorId = `${id}-error`;
	return (
		<div className="flex flex-col gap-1">
			<label htmlFor={id} className="text-sm font-bold text-foreground">
				{label}
				{required ? <span className="text-danger"> *</span> : null}
			</label>
			<input
				id={id}
				name={id}
				type={type}
				value={value}
				autoComplete={autoComplete}
				required={required}
				disabled={disabled}
				readOnly={readOnly}
				aria-invalid={error === null ? undefined : true}
				aria-describedby={error === null ? undefined : errorId}
				className={inputClassName(error !== null, readOnly)}
				onChange={(event) => onChange(event.target.value)}
			/>
			{error === null ? null : (
				<p id={errorId} className="text-sm text-danger">
					{error}
				</p>
			)}
		</div>
	);
}
