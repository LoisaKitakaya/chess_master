import { A } from "@solidjs/router";
import type { Component } from "solid-js";
import SEO from "../lib/components/seo";

const NotFound: Component = () => {
  return (
    <>
      <SEO title="Page Not Found" />
      <div class="min-h-[70vh] flex flex-col items-center justify-center text-center px-6 gap-4">
        <h1 class="text-6xl font-bold text-primary">404</h1>
        <p class="text-xl text-base-content/80">
          That square does not exist on the board.
        </p>
        <A href="/" class="btn btn-primary mt-2">
          Back to Home
        </A>
      </div>
    </>
  );
};

export default NotFound;
