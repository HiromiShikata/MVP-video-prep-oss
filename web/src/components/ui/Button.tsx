import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: ButtonVariant;
};

const variantClassName: Record<ButtonVariant, string> = {
	primary: "bg-primary text-primary-foreground hover:opacity-90",
	secondary:
		"border border-border bg-background text-foreground hover:bg-muted",
	danger: "bg-danger text-background hover:opacity-90",
};

export function Button({
	variant = "primary",
	className = "",
	type = "button",
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-base font-bold ${variantClassName[variant]} ${className}`}
			{...rest}
		/>
	);
}
