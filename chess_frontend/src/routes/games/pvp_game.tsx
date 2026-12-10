import { useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createSignal, Show, type Component } from "solid-js";
import toast from "solid-toast";
import { api } from "../../lib/api/endpoints";
import { ApiError } from "../../lib/api/http";
import ChessGameRoom from "../../lib/components/chess/ChessGameRoom";
import LoadingComponent from "../../lib/components/loading";
import SEO from "../../lib/components/seo";

const PVPGame: Component = () => {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [ready, setReady] = createSignal(false);

  createEffect(() => {
    const gameId = params.id;
    const shouldJoin = searchParams.move === "join";
    if (!gameId) return;

    if (!shouldJoin) {
      setReady(true);
      return;
    }

    setReady(false);
    const performJoin = async () => {
      try {
        await api.games.joinPvp(gameId);
        toast.success("Joined match!");
      } catch (err: unknown) {
        toast.error(
          err instanceof ApiError ? err.message : "Could not join game."
        );
      } finally {
        setSearchParams({ move: "play" });
        setReady(true);
      }
    };

    void performJoin();
  });

  return (
    <>
      <SEO title={`PvP Match | ${params.id ?? ""}`} />
      <Show when={ready() && params.id} fallback={<LoadingComponent />}>
        {(gameId) => <ChessGameRoom gameId={gameId()} mode="pvp" />}
      </Show>
    </>
  );
};

export default PVPGame;
