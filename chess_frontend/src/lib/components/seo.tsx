import { Title } from "@solidjs/meta";
import type { Component } from "solid-js";

interface SEOProps {
  title: string;
}

const SEO: Component<SEOProps> = (props) => {
  return <Title>{props.title} | Chess Master</Title>;
};

export default SEO;
