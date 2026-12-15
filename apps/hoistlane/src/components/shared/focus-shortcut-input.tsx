import { useEffect, useRef } from "react";
import { Input } from "~/components/ui/input";

type Props = React.ComponentPropsWithoutRef<typeof Input>;

export const FocusShortcutInput = (props: Props) => {
	const inputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			// Ctrl/Cmd+K belongs to the command palette, so the page filter uses "/".
			if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;

			const target = e.target as HTMLElement | null;
			if (target) {
				const tag = target.tagName;
				if (
					target.isContentEditable ||
					tag === "INPUT" ||
					tag === "TEXTAREA" ||
					tag === "SELECT" ||
					target.getAttribute("role") === "textbox"
				)
					return;
			}

			e.preventDefault();
			inputRef.current?.focus();
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	return <Input aria-keyshortcuts="/" {...props} ref={inputRef} />;
};
