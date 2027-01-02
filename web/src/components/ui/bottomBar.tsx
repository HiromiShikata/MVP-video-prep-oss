import {
	type ReactNode,
	createContext,
	useContext,
	useEffect,
	useRef,
} from "react";

const pageBottomSpacePx = 24;

export const bottomBarSpacePx = (barHeightPx: number): number =>
	barHeightPx > 0 ? barHeightPx + pageBottomSpacePx : pageBottomSpacePx;

const phoneQuery = "(max-width: 767px)";

export const BottomBarHeightContext = createContext<(heightPx: number) => void>(
	() => {},
);

export function BottomActionBar({ children }: { children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null);
	const reportHeight = useContext(BottomBarHeightContext);
	useEffect(() => {
		const element = ref.current;
		if (element === null) {
			return;
		}
		const media = window.matchMedia(phoneQuery);
		const measure = () =>
			reportHeight(media.matches ? element.getBoundingClientRect().height : 0);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(element);
		media.addEventListener("change", measure);
		return () => {
			observer.disconnect();
			media.removeEventListener("change", measure);
			reportHeight(0);
		};
	}, [reportHeight]);
	return (
		<div
			ref={ref}
			className="fixed inset-x-0 bottom-0 z-10 w-full border-t border-border bg-background p-4 md:static md:w-auto md:border-0 md:bg-transparent md:p-0"
		>
			{children}
		</div>
	);
}
