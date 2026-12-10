import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  PieController,
  PolarAreaController,
  RadialLinearScale,
  Title,
  Tooltip,
} from "chart.js";
import {
  createEffect,
  createSignal,
  onCleanup,
  Show,
  type Component,
} from "solid-js";
import type { UserStatsResponse } from "../types/api";
import { buildAvatarUrl } from "../utils/string_methods";

Chart.register(
  ArcElement,
  BarElement,
  BarController,
  PieController,
  PolarAreaController,
  CategoryScale,
  LinearScale,
  RadialLinearScale,
  Tooltip,
  Legend,
  Title
);

interface PlayerStatsViewProps {
  heading: string;
  stats: UserStatsResponse;
}

const PlayerStatsView: Component<PlayerStatsViewProps> = (props) => {
  const [showCharts, setShowCharts] = createSignal(false);

  let resultsCanvas: HTMLCanvasElement | undefined;
  let gamesCanvas: HTMLCanvasElement | undefined;
  let winRateCanvas: HTMLCanvasElement | undefined;

  const activeCharts: Chart[] = [];

  const destroyCharts = () => {
    while (activeCharts.length > 0) {
      activeCharts.pop()?.destroy();
    }
  };

  createEffect(() => {
    const visible = showCharts();
    const s = props.stats;
    destroyCharts();

    if (!visible) return;

    queueMicrotask(() => {
      if (resultsCanvas) {
        activeCharts.push(
          new Chart(resultsCanvas, {
            type: "pie",
            data: {
              labels: ["Wins", "Draws", "Losses"],
              datasets: [
                {
                  data: [s.user.wins, s.user.draws, s.user.losses],
                  backgroundColor: ["#22c55e", "#eab308", "#ef4444"],
                },
              ],
            },
            options: { responsive: true, maintainAspectRatio: false },
          })
        );
      }

      if (gamesCanvas) {
        activeCharts.push(
          new Chart(gamesCanvas, {
            type: "bar",
            data: {
              labels: ["Total", "Standard", "Ranked"],
              datasets: [
                {
                  label: "Games Played",
                  data: [
                    s.total_games_played,
                    s.total_standard_games_played,
                    s.total_ranked_games_played,
                  ],
                  backgroundColor: ["#3b82f6", "#06b6d4", "#a855f7"],
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              scales: { y: { beginAtZero: true } },
            },
          })
        );
      }

      if (winRateCanvas) {
        activeCharts.push(
          new Chart(winRateCanvas, {
            type: "polarArea",
            data: {
              labels: ["General %", "Standard %", "Ranked %"],
              datasets: [
                {
                  data: [
                    s.general_win_rate,
                    s.standard_win_rate,
                    s.ranked_win_rate,
                  ],
                  backgroundColor: [
                    "rgba(34, 197, 94, 0.65)",
                    "rgba(59, 130, 246, 0.65)",
                    "rgba(168, 85, 247, 0.65)",
                  ],
                },
              ],
            },
            options: { responsive: true, maintainAspectRatio: false },
          })
        );
      }
    });
  });

  onCleanup(destroyCharts);

  return (
    <div class="py-4 px-4 sm:px-8 lg:px-16 max-w-6xl mx-auto">
      <div class="navbar bg-base-200 shadow-lg rounded-2xl px-4 mb-6">
        <div class="navbar-start">
          <h1 class="text-2xl sm:text-3xl font-semibold">{props.heading}</h1>
        </div>
        <div class="navbar-end">
          <label class="label cursor-pointer gap-2">
            <span class="label-text text-sm">Charts</span>
            <input
              type="checkbox"
              class="toggle toggle-primary"
              checked={showCharts()}
              onChange={(e) => setShowCharts(e.currentTarget.checked)}
            />
          </label>
        </div>
      </div>

      <div class="card bg-base-200 shadow-xl mb-6">
        <div class="card-body flex-col sm:flex-row items-center gap-6">
          <div class="avatar">
            <div class="w-24 rounded-full ring ring-primary ring-offset-base-100 ring-offset-2">
              <img
                src={buildAvatarUrl(props.stats.user.username)}
                alt={`${props.stats.user.username} avatar`}
              />
            </div>
          </div>
          <div class="text-center sm:text-left">
            <h2 class="text-3xl font-bold">{props.stats.user.username}</h2>
            <div class="flex flex-wrap justify-center sm:justify-start gap-2 mt-2">
              <span class="badge badge-primary badge-lg">
                Elo: {props.stats.user.elo.toLocaleString("en-US")}
              </span>
              <span class="badge badge-secondary badge-lg">
                {props.stats.user.rank}
              </span>
            </div>
          </div>
        </div>
      </div>

      <Show
        when={!showCharts()}
        fallback={
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div class="card bg-base-200 shadow-lg p-4 h-80">
              <h3 class="font-semibold mb-2">Win / Draw / Loss</h3>
              <div class="relative flex-1">
                <canvas ref={resultsCanvas} />
              </div>
            </div>
            <div class="card bg-base-200 shadow-lg p-4 h-80">
              <h3 class="font-semibold mb-2">Games Played</h3>
              <div class="relative flex-1">
                <canvas ref={gamesCanvas} />
              </div>
            </div>
            <div class="card bg-base-200 shadow-lg p-4 h-80">
              <h3 class="font-semibold mb-2">Win Rates (%)</h3>
              <div class="relative flex-1">
                <canvas ref={winRateCanvas} />
              </div>
            </div>
          </div>
        }
      >
        <div class="flex flex-col gap-6">
          <div class="stats stats-vertical md:stats-horizontal shadow bg-base-200 w-full">
            <div class="stat">
              <div class="stat-title">Wins</div>
              <div class="stat-value text-success">
                {props.stats.user.wins.toLocaleString("en-US")}
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Draws</div>
              <div class="stat-value text-warning">
                {props.stats.user.draws.toLocaleString("en-US")}
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Losses</div>
              <div class="stat-value text-error">
                {props.stats.user.losses.toLocaleString("en-US")}
              </div>
            </div>
          </div>

          <div class="stats stats-vertical md:stats-horizontal shadow bg-base-200 w-full">
            <div class="stat">
              <div class="stat-title">Total Games</div>
              <div class="stat-value">
                {props.stats.total_games_played.toLocaleString("en-US")}
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Standard Games</div>
              <div class="stat-value">
                {props.stats.total_standard_games_played.toLocaleString("en-US")}
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Ranked Games</div>
              <div class="stat-value">
                {props.stats.total_ranked_games_played.toLocaleString("en-US")}
              </div>
            </div>
          </div>

          <div class="stats stats-vertical md:stats-horizontal shadow bg-base-200 w-full">
            <div class="stat">
              <div class="stat-title">General Win Rate</div>
              <div class="stat-value text-info">
                {props.stats.general_win_rate.toFixed(1)}%
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Standard Win Rate</div>
              <div class="stat-value text-info">
                {props.stats.standard_win_rate.toFixed(1)}%
              </div>
            </div>
            <div class="stat">
              <div class="stat-title">Ranked Win Rate</div>
              <div class="stat-value text-info">
                {props.stats.ranked_win_rate.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default PlayerStatsView;
