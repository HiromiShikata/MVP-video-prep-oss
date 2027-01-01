import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary";

/** `icon` is a square 36px button that holds one icon. */
export type ButtonSize = "default" | "icon";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
};

const sizeClassName: Record<ButtonSize, string> = {
	default: "min-h-10 px-4",
	icon: "size-9 shrink-0 p-0",
};

const variantClassName: Record<ButtonVariant, string> = {
	primary: "bg-primary text-primary-foreground hover:opacity-90",
	secondary:
		"border border-border bg-background text-foreground hover:bg-muted",
};

export function Button({
	variant = "primary",
	size = "default",
	className = "",
	type = "button",
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-base font-bold ${sizeClassName[size]} ${variantClassName[variant]} ${className}`}
			{...rest}
		/>
	);
}
