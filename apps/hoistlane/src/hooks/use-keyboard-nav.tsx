import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { type ServiceKind, TAB_SHORTCUTS, tabsFor } from "~/lib/service-tabs";

/** `g` then a letter switches service tabs, like GitHub. See TAB_SHORTCUTS. */
export function UseKeyboardNav({ forPage }: { forPage: ServiceKind }) {
	const navigate = useNavigate();
	const armedUntil = useRef(0);

	useEffect(() => {
		const available = tabsFor(forPage);
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			const active = event.target as HTMLElement | null;
			if (active) {
				const tag = active.tagName;
				if (
					active.isContentEditable ||
					tag === "INPUT" ||
					tag === "TEXTAREA" ||
					tag === "SELECT" ||
					active.getAttribute("role") === "textbox"
				)
					return;
			}

			if (Date.now() < armedUntil.current) {
				armedUntil.current = 0;
				const tab = TAB_SHORTCUTS[event.key];
				if (tab && available.includes(tab)) {
					navigate({
						to: ".",
						search: (prev: Record<string, unknown>) => {
							const { section: _section, ...rest } = prev;
							return { ...rest, tab };
						},
					});
				}
			} else if (event.key === "g") {
				armedUntil.current = Date.now() + 1500;
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [forPage, navigate]);

	return null;
}
