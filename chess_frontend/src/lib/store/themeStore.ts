import { createStore } from "solid-js/store";

const [theme, setTheme] = createStore({
  activeTheme: localStorage.getItem("theme") || "",
});

const changeTheme = (theme: string) => {
  document.documentElement.setAttribute("data-theme", theme);

  localStorage.setItem("theme", theme);

  setTheme({
    activeTheme: theme,
  });
};

export { theme, changeTheme };
