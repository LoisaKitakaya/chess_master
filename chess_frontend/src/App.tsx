import { JSX, onMount, Suspense, type Component } from "solid-js";
import { Toaster } from "solid-toast";
import AppErrorBoundary from "./lib/components/AppErrorBoundary";
import PageLayout from "./lib/components/layout";
import LoadingComponent from "./lib/components/loading";
import { theme } from "./lib/store/themeStore";

const App: Component<{ children?: JSX.Element }> = (props) => {
  onMount(() => {
    document.documentElement.setAttribute(
      "data-theme",
      theme.activeTheme || "dark"
    );
  });

  return (
    <>
      <PageLayout>
        <AppErrorBoundary>
          <Suspense fallback={<LoadingComponent />}>{props.children}</Suspense>
        </AppErrorBoundary>
      </PageLayout>

      <Toaster position="top-right" />
    </>
  );
};

export default App;
