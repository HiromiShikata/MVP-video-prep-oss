import { Film } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
	BottomActionBar,
	BottomBarHeightContext,
	bottomBarSpacePx,
} from "./bottomBar";

export type AuthCardProps = {
	productName: string;
	title: string;
	action?: ReactNode;
	children: ReactNode;
};

/** The centered layout of the screens shown before sign-in. */
export function AuthCard({
	productName,
	title,
	action,
	children,
}: AuthCardProps) {
	const [barHeight, setBarHeight] = useState(0);
	return (
		<div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-4">
			<div className="flex flex-col items-center gap-2">
				<span className="flex size-12 items-center justify-center rounded-lg text-primary">
					<Film aria-hidden="true" size={20} />
				</span>
				<span className="text-xl font-bold text-foreground">{productName}</span>
			</div>
			<BottomBarHeightContext.Provider value={setBarHeight}>
				<section
					className="flex w-full max-w-md flex-col gap-4 rounded-lg border border-border bg-background p-6"
					style={{ paddingBottom: `${bottomBarSpacePx(barHeight)}px` }}
				>
					<h1 className="text-xl font-bold text-foreground">{title}</h1>
					{children}
					{action === undefined ? null : (
						<BottomActionBar>{action}</BottomActionBar>
					)}
				</section>
			</BottomBarHeightContext.Provider>
		</div>
	);
}
