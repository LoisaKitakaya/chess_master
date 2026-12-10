"""Async Stockfish 17.1 UCI worker pool powered by python-chess."""

import asyncio
import logging
from contextlib import suppress
from dataclasses import dataclass

import chess
import chess.engine

from app.core.config import get_settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class DifficultyProfile:
    """Calibrated Stockfish 17.1 UCI configuration for levels 1-8."""

    skill_level: int | None
    uci_elo: int | None
    time_limit_s: float
    depth_limit: int | None


DIFFICULTY_PROFILES: dict[int, DifficultyProfile] = {
    1: DifficultyProfile(skill_level=0, uci_elo=None, time_limit_s=0.06, depth_limit=1),
    2: DifficultyProfile(skill_level=2, uci_elo=None, time_limit_s=0.08, depth_limit=2),
    3: DifficultyProfile(skill_level=5, uci_elo=None, time_limit_s=0.12, depth_limit=4),
    4: DifficultyProfile(skill_level=None, uci_elo=1450, time_limit_s=0.20, depth_limit=10),
    5: DifficultyProfile(skill_level=None, uci_elo=1700, time_limit_s=0.25, depth_limit=12),
    6: DifficultyProfile(skill_level=None, uci_elo=1950, time_limit_s=0.35, depth_limit=14),
    7: DifficultyProfile(skill_level=None, uci_elo=2200, time_limit_s=0.45, depth_limit=16),
    8: DifficultyProfile(skill_level=20, uci_elo=None, time_limit_s=0.60, depth_limit=18),
}


class StockfishEnginePool:
    """Bounded async pool of Stockfish UCI processes so AI turns never block PvP."""

    def __init__(self, stockfish_path: str | None = None, max_workers: int = 2) -> None:
        self._stockfish_path = stockfish_path or get_settings().stockfish_path
        self._semaphore = asyncio.Semaphore(max_workers)
        self._idle_engines: list[chess.engine.UciProtocol] = []
        self._pool_lock = asyncio.Lock()

    async def _acquire_engine(self) -> chess.engine.UciProtocol:
        async with self._pool_lock:
            while self._idle_engines:
                engine = self._idle_engines.pop()
                if not engine.returncode.done():
                    return engine

        _transport, engine = await chess.engine.popen_uci(self._stockfish_path)
        await engine.configure({"Threads": 1, "Hash": 16})
        return engine

    async def _release_engine(self, engine: chess.engine.UciProtocol) -> None:
        if engine.returncode.done():
            return
        async with self._pool_lock:
            self._idle_engines.append(engine)

    async def choose_move(self, fen: str, level: int = 3) -> str:
        """Compute a legal UCI move from Stockfish for the given FEN and difficulty (1-8)."""
        board = chess.Board(fen)
        if board.is_game_over():
            raise ValueError("Cannot compute AI move for a finished board")

        clamped = max(1, min(8, level))
        profile = DIFFICULTY_PROFILES[clamped]

        async with self._semaphore:
            engine = await self._acquire_engine()
            try:
                config: dict[str, int | bool] = {}
                if profile.uci_elo is not None:
                    config["UCI_LimitStrength"] = True
                    config["UCI_Elo"] = profile.uci_elo
                else:
                    config["UCI_LimitStrength"] = False
                    if profile.skill_level is not None:
                        config["Skill Level"] = profile.skill_level

                await engine.configure(config)
                limit = chess.engine.Limit(
                    time=profile.time_limit_s,
                    depth=profile.depth_limit,
                )
                result = await engine.play(board, limit)
                if result.move is None or result.move not in board.legal_moves:
                    raise RuntimeError("Stockfish returned no legal move")
                return result.move.uci()
            except Exception:
                logger.exception("Stockfish engine error; discarding worker instance")
                with suppress(Exception):
                    await engine.quit()
                raise
            else:
                await self._release_engine(engine)

    async def shutdown(self) -> None:
        """Gracefully terminate all idle Stockfish processes on app shutdown."""
        async with self._pool_lock:
            engines = list(self._idle_engines)
            self._idle_engines.clear()

        for engine in engines:
            try:
                if not engine.returncode.done():
                    await engine.quit()
            except Exception:
                logger.warning("Failed to cleanly quit Stockfish worker", exc_info=True)


_engine_pool: StockfishEnginePool | None = None


def get_ai_engine() -> StockfishEnginePool:
    """Return the shared StockfishEnginePool singleton."""
    global _engine_pool
    if _engine_pool is None:
        _engine_pool = StockfishEnginePool()
    return _engine_pool


def set_ai_engine(pool: StockfishEnginePool | None) -> None:
    """Override the AI engine pool (used in tests)."""
    global _engine_pool
    _engine_pool = pool


async def shutdown_ai_engine() -> None:
    """Close the shared StockfishEnginePool cleanly on app shutdown."""
    global _engine_pool
    if _engine_pool is not None:
        await _engine_pool.shutdown()
        _engine_pool = None
