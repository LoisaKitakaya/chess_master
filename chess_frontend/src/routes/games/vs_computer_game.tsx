import { useParams } from "@solidjs/router";
import { Show, type Component } from "solid-js";
import ChessGameRoom from "../../lib/components/chess/ChessGameRoom";
import SEO from "../../lib/components/seo";

const VsComputerGame: Component = () => {
  const params = useParams();

  return (
    <>
      <SEO title={`vs Stockfish | ${params.id ?? ""}`} />
      <Show when={params.id}>
        {(gameId) => <ChessGameRoom gameId={gameId()} mode="ai" />}
      </Show>
    </>
  );
};

export default VsComputerGame;
