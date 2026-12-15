export const DARK_QUERY = "(prefers-color-scheme: dark)";
export const THEME_COLORS = { light: "#FFFFFF", dark: "#1A1A1A" } as const;

// Runs before first paint so a saved dark theme never flashes light.
export const THEME_INIT_SCRIPT = `(function(){var d=document.documentElement;try{var t=JSON.parse(localStorage.getItem("dslm.preferences")||"{}").theme;var dark=t==="dark"||(t!=="light"&&window.matchMedia("${DARK_QUERY}").matches);d.dataset.theme=dark?"dark":"light";}catch(e){d.dataset.theme="light";}})();`;
