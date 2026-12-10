import { createSignal, For, type Component } from "solid-js";
import { changeTheme, theme } from "../store/themeStore";

const DAISYUI_THEMES = [
  "light",
  "dark",
  "cupcake",
  "bumblebee",
  "emerald",
  "corporate",
  "synthwave",
  "retro",
  "cyberpunk",
  "valentine",
  "halloween",
  "garden",
  "forest",
  "aqua",
  "lofi",
  "pastel",
  "fantasy",
  "wireframe",
  "black",
  "luxury",
  "dracula",
  "cmyk",
  "autumn",
  "business",
  "acid",
  "lemonade",
  "night",
  "coffee",
  "winter",
  "dim",
  "nord",
  "sunset",
  "caramellatte",
  "abyss",
  "silk",
] as const;

const AppThemes: Component = () => {
  const [currentTheme, setCurrentTheme] = createSignal(
    theme.activeTheme || "dark"
  );

  const handleChange = (event: Event) => {
    const newTheme = (event.currentTarget as HTMLSelectElement).value;
    setCurrentTheme(newTheme);
    changeTheme(newTheme);
  };

  return (
    <fieldset class="fieldset">
      <label class="fieldset-legend" for="app-theme-select">
        Theme
      </label>
      <select
        id="app-theme-select"
        class="select select-sm px-2 w-full"
        value={currentTheme()}
        onChange={handleChange}
      >
        <For each={DAISYUI_THEMES}>
          {(themeName) => <option value={themeName}>{themeName}</option>}
        </For>
      </select>
    </fieldset>
  );
};

export default AppThemes;
