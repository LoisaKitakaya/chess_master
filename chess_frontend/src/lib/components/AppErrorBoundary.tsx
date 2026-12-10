import { ErrorBoundary, type Component, type JSX } from "solid-js";

const AppErrorBoundary: Component<{ children: JSX.Element }> = (props) => {
  return (
    <ErrorBoundary
      fallback={(err, reset) => (
        <div class="min-h-[70vh] flex items-center justify-center p-6">
          <div class="card bg-base-200 shadow-2xl max-w-md w-full text-center">
            <div class="card-body gap-3">
              <h1 class="text-2xl font-bold text-error">Something went wrong</h1>
              <p class="text-sm text-base-content/75">
                {err instanceof Error ? err.message : "An unexpected error occurred."}
              </p>
              <div class="card-actions justify-center mt-2">
                <button
                  type="button"
                  class="btn btn-primary btn-sm"
                  onClick={reset}
                >
                  Try Again
                </button>
                <a href="/" class="btn btn-ghost btn-sm">
                  Back to Home
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    >
      {props.children}
    </ErrorBoundary>
  );
};

export default AppErrorBoundary;
