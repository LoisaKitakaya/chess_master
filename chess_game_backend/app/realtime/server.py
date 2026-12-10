"""Socket.IO AsyncServer with JWT handshake auth, presence, and live chess gameplay."""

import asyncio
import logging
import time
from typing import Any

import jwt
import socketio

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.game.matchmaking import get_matchmaking_service
from app.game.service import GameActionError, get_game_service
from app.redis.client import PresenceStore, get_redis

logger = logging.getLogger(__name__)

RECONNECT_GRACE_SECONDS = 45

_sio_instance: socketio.AsyncServer | None = None
_background_tasks: set[asyncio.Task[None]] = set()


def get_socketio() -> socketio.AsyncServer | None:
    """Return the active Socket.IO server singleton if initialized."""
    return _sio_instance


def _track_task(coro: Any) -> asyncio.Task[None]:
    """Schedule a background coroutine and retain a strong reference until completion."""
    task: asyncio.Task[None] = asyncio.create_task(coro)
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)
    return task


def _room(game_id: str) -> str:
    return f"game:{game_id}"


def _user_room(user_id: str) -> str:
    return f"user:{user_id}"


def create_socketio_server(*, use_redis_manager: bool = True) -> socketio.AsyncServer:
    """Create and configure the Socket.IO AsyncServer with full chess gameplay events."""
    global _sio_instance

    settings = get_settings()
    client_manager = (
        socketio.AsyncRedisManager(settings.redis_url) if use_redis_manager else None
    )

    sio = socketio.AsyncServer(
        async_mode="asgi",
        cors_allowed_origins=settings.cors_origins,
        client_manager=client_manager,
        logger=settings.debug,
        engineio_logger=settings.debug,
    )
    _sio_instance = sio

    def _presence() -> PresenceStore:
        return PresenceStore(get_redis(), ttl_seconds=settings.presence_ttl_seconds)

    async def _require_session(sid: str) -> tuple[str, str]:
        session = await sio.get_session(sid)
        if not isinstance(session, dict) or not isinstance(session.get("user_id"), str):
            raise GameActionError("Unauthenticated socket session")
        return session["user_id"], str(session.get("username", "Player"))

    async def _run_ai_reply(game_id: str) -> None:
        service = get_game_service()
        try:
            # Brief human-friendly pacing so the player sees their own move settle first
            await asyncio.sleep(0.25)
            outcome = await service.play_ai_move(game_id)
            if outcome is None:
                return
            state, just_ended = outcome
            payload = state.to_client_payload()
            await sio.emit("move_made", payload, room=_room(game_id))
            if just_ended:
                await sio.emit("game_over", payload, room=_room(game_id))
        except Exception:
            logger.exception("Stockfish AI move failed for game_id=%s", game_id)
            await sio.emit(
                "game_error",
                {"game_id": game_id, "error": "Stockfish failed to calculate a move"},
                room=_room(game_id),
            )

    async def _schedule_disconnect_forfeit(game_id: str, user_id: str) -> None:
        await asyncio.sleep(RECONNECT_GRACE_SECONDS)
        if await _presence().is_user_online(user_id):
            return
        state = await get_game_service().forfeit_disconnected_player(game_id, user_id)
        if state is not None:
            await sio.emit("game_over", state.to_client_payload(), room=_room(game_id))

    async def handle_connect(
        sid: str,
        _environ: dict[str, Any],
        auth: dict[str, Any] | None,
    ) -> bool:
        """Authenticate WebSocket handshake via Bearer JWT in auth payload."""
        if not isinstance(auth, dict) or not isinstance(auth.get("token"), str):
            logger.warning("Rejected unauthenticated Socket.IO connect sid=%s", sid)
            return False

        try:
            payload = decode_access_token(auth["token"])
            user_id = str(payload["sub"])
            username = str(payload.get("username", ""))
        except (jwt.InvalidTokenError, KeyError, ValueError):
            logger.warning("Rejected invalid JWT on Socket.IO connect sid=%s", sid)
            return False

        await sio.save_session(sid, {"user_id": user_id, "username": username})
        await sio.enter_room(sid, _user_room(user_id))
        await _presence().register_connection(user_id, sid)
        logger.info("Socket.IO connected sid=%s user_id=%s", sid, user_id)

        # Notify any active PvP games that this player is back online
        active_games = await get_game_service().list_active_pvp_game_ids_for_user(user_id)
        for gid in active_games:
            await sio.emit(
                "opponent_status",
                {
                    "game_id": gid,
                    "user_id": user_id,
                    "connected": True,
                    "reconnect_deadline_ms": None,
                },
                room=_room(gid),
            )
        return True

    async def handle_disconnect(sid: str) -> None:
        """Unregister this SID and schedule reconnect grace forfeit only if no tabs remain."""
        user_id, remaining = await _presence().unregister_connection(sid)
        logger.info(
            "Socket.IO disconnected sid=%s user_id=%s remaining_sids=%d",
            sid,
            user_id,
            remaining,
        )
        if user_id and remaining == 0:
            await get_matchmaking_service().cancel(user_id)
            active_games = await get_game_service().list_active_pvp_game_ids_for_user(user_id)
            deadline_ms = int((time.time() + RECONNECT_GRACE_SECONDS) * 1000)
            for gid in active_games:
                await sio.emit(
                    "opponent_status",
                    {
                        "game_id": gid,
                        "user_id": user_id,
                        "connected": False,
                        "reconnect_deadline_ms": deadline_ms,
                    },
                    room=_room(gid),
                )
                _track_task(_schedule_disconnect_forfeit(gid, user_id))

    async def handle_ping(sid: str, data: dict[str, Any] | None = None) -> None:
        """Heartbeat handler: refreshes presence TTL and replies only to sender."""
        session = await sio.get_session(sid)
        user_id = session.get("user_id") if isinstance(session, dict) else None
        if isinstance(user_id, str):
            await _presence().refresh_connection(user_id, sid)
        client_ts = data.get("ts") if isinstance(data, dict) else None
        await sio.emit("pong", {"sid": sid, "ts": client_ts}, to=sid)

    async def handle_join_game(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Join a game room and return authoritative state snapshot + chat history."""
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]

            service = get_game_service()
            state = await service.get_or_hydrate_state(game_id)
            await sio.enter_room(sid, _room(game_id))
            chat_messages = await service.get_chat_history(game_id)

            is_participant = (
                state.white_player is not None and state.white_player.id == user_id
            ) or (state.black_player is not None and state.black_player.id == user_id)
            if is_participant:
                await sio.emit(
                    "opponent_status",
                    {
                        "game_id": game_id,
                        "user_id": user_id,
                        "connected": True,
                        "reconnect_deadline_ms": None,
                    },
                    room=_room(game_id),
                    skip_sid=sid,
                )

            # If player chose Black against AI and game hasn't started moving yet, trigger White AI
            if service.is_ai_turn(state):
                _track_task(_run_ai_reply(game_id))

            return {
                "ok": True,
                "state": state.to_client_payload(),
                "chat_messages": chat_messages,
            }
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}
        except Exception:
            logger.exception("Unhandled error in join_game")
            return {"ok": False, "error": "Failed to join game"}

    async def handle_leave_game(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Leave a game room cleanly."""
        if isinstance(data, dict) and isinstance(data.get("game_id"), str):
            await sio.leave_room(sid, _room(data["game_id"]))
        return {"ok": True}

    async def handle_make_move(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        """Validate and apply a move, broadcast to the room, and trigger AI reply if needed."""
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict):
                raise GameActionError("Invalid move payload")

            game_id = data.get("game_id")
            from_sq = data.get("from")
            to_sq = data.get("to")
            promotion = data.get("promotion")

            if (
                not isinstance(game_id, str)
                or not isinstance(from_sq, str)
                or not isinstance(to_sq, str)
            ):
                raise GameActionError("Missing game_id, from, or to square")
            if promotion is not None and not isinstance(promotion, str):
                raise GameActionError("Invalid promotion piece")

            service = get_game_service()
            state, just_ended = await service.make_move(
                game_id=game_id,
                user_id=user_id,
                from_sq=from_sq,
                to_sq=to_sq,
                promotion=promotion,
            )
            payload = state.to_client_payload()
            await sio.emit("move_made", payload, room=_room(game_id))
            if just_ended:
                await sio.emit("game_over", payload, room=_room(game_id))
            elif service.is_ai_turn(state):
                _track_task(_run_ai_reply(game_id))

            return {"ok": True, "state": payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}
        except Exception:
            logger.exception("Unhandled error in make_move")
            return {"ok": False, "error": "Could not process move"}

    async def handle_resign(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            state = await get_game_service().resign(game_id, user_id)
            payload = state.to_client_payload()
            await sio.emit("game_over", payload, room=_room(game_id))
            return {"ok": True, "state": payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_abort_game(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            state = await get_game_service().abort_game(game_id, user_id)
            payload = state.to_client_payload()
            await sio.emit("game_over", payload, room=_room(game_id))
            return {"ok": True, "state": payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_offer_draw(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, username = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            state = await get_game_service().offer_draw(game_id, user_id)
            await sio.emit(
                "draw_offered",
                {"game_id": game_id, "offered_by": user_id, "username": username},
                room=_room(game_id),
            )
            return {"ok": True, "state": state.to_client_payload()}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_respond_draw(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, _ = await _require_session(sid)
            if (
                not isinstance(data, dict)
                or not isinstance(data.get("game_id"), str)
                or not isinstance(data.get("accept"), bool)
            ):
                raise GameActionError("Missing game_id or accept boolean")
            game_id = data["game_id"]
            accept = data["accept"]
            state, ended = await get_game_service().respond_draw(game_id, user_id, accept)
            payload = state.to_client_payload()
            if ended:
                await sio.emit("game_over", payload, room=_room(game_id))
            else:
                await sio.emit("draw_declined", {"game_id": game_id}, room=_room(game_id))
            return {"ok": True, "state": payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_offer_rematch(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, username = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            state, immediate_new_game_id = await get_game_service().offer_rematch(game_id, user_id)
            if immediate_new_game_id is not None:
                await sio.emit(
                    "rematch_accepted",
                    {"game_id": game_id, "new_game_id": immediate_new_game_id, "is_ai": True},
                    room=_room(game_id),
                )
                return {"ok": True, "new_game_id": immediate_new_game_id}

            await sio.emit(
                "rematch_offered",
                {"game_id": game_id, "offered_by": user_id, "username": username},
                room=_room(game_id),
            )
            return {"ok": True, "state": state.to_client_payload()}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_accept_rematch(
        sid: str, data: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            new_game_id = await get_game_service().accept_rematch(game_id, user_id)
            await sio.emit(
                "rematch_accepted",
                {"game_id": game_id, "new_game_id": new_game_id, "is_ai": False},
                room=_room(game_id),
            )
            return {"ok": True, "new_game_id": new_game_id}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_claim_timeout(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            await _require_session(sid)
            if not isinstance(data, dict) or not isinstance(data.get("game_id"), str):
                raise GameActionError("Missing game_id")
            game_id = data["game_id"]
            state, ended = await get_game_service().claim_timeout(game_id)
            payload = state.to_client_payload()
            if ended:
                await sio.emit("game_over", payload, room=_room(game_id))
            return {"ok": True, "ended": ended, "state": payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_chat_message(sid: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            user_id, username = await _require_session(sid)
            if (
                not isinstance(data, dict)
                or not isinstance(data.get("game_id"), str)
                or not isinstance(data.get("message"), str)
            ):
                raise GameActionError("Missing game_id or message")
            game_id = data["game_id"]
            msg_payload = await get_game_service().add_chat_message(
                game_id=game_id,
                user_id=user_id,
                username=username,
                message=data["message"],
            )
            await sio.emit("chat_message", msg_payload, room=_room(game_id))
            return {"ok": True, "chat_message": msg_payload}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    async def handle_queue_matchmaking(
        sid: str, data: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        """Join a quick-play matchmaking queue or pair immediately with a waiting opponent."""
        try:
            user_id, _ = await _require_session(sid)
            if not isinstance(data, dict):
                raise GameActionError("Invalid matchmaking payload")

            variant = data.get("variant", "standard")
            initial_ms = data.get("time_control_initial_ms", 300_000)
            increment_ms = data.get("time_control_increment_ms", 0)
            if variant not in ("standard", "ranked"):
                raise GameActionError("Variant must be 'standard' or 'ranked'")
            if not isinstance(initial_ms, int) or not isinstance(increment_ms, int):
                raise GameActionError("Time control values must be integers")

            result = await get_matchmaking_service().enqueue_or_match(
                user_id=user_id,
                variant=variant,
                time_control_initial_ms=initial_ms,
                time_control_increment_ms=increment_ms,
            )
            if not result.matched or result.game_id is None:
                return {"ok": True, "status": "queued"}

            if result.white_user_id:
                await sio.emit(
                    "match_found",
                    {
                        "game_id": result.game_id,
                        "color": "white",
                        "opponent": result.black_username or "Opponent",
                    },
                    room=_user_room(result.white_user_id),
                )
            if result.black_user_id:
                await sio.emit(
                    "match_found",
                    {
                        "game_id": result.game_id,
                        "color": "black",
                        "opponent": result.white_username or "Opponent",
                    },
                    room=_user_room(result.black_user_id),
                )
            return {"ok": True, "status": "matched", "game_id": result.game_id}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}
        except Exception:
            logger.exception("Unhandled error in queue_matchmaking")
            return {"ok": False, "error": "Matchmaking failed"}

    async def handle_cancel_matchmaking(
        sid: str, _data: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        """Remove the current user from any active matchmaking queue."""
        try:
            user_id, _ = await _require_session(sid)
            removed = await get_matchmaking_service().cancel(user_id)
            return {"ok": True, "removed": removed}
        except GameActionError as exc:
            return {"ok": False, "error": str(exc)}

    sio.on("connect", handle_connect)
    sio.on("disconnect", handle_disconnect)
    sio.on("ping", handle_ping)
    sio.on("join_game", handle_join_game)
    sio.on("leave_game", handle_leave_game)
    sio.on("make_move", handle_make_move)
    sio.on("resign", handle_resign)
    sio.on("abort_game", handle_abort_game)
    sio.on("offer_draw", handle_offer_draw)
    sio.on("respond_draw", handle_respond_draw)
    sio.on("offer_rematch", handle_offer_rematch)
    sio.on("accept_rematch", handle_accept_rematch)
    sio.on("claim_timeout", handle_claim_timeout)
    sio.on("chat_message", handle_chat_message)
    sio.on("queue_matchmaking", handle_queue_matchmaking)
    sio.on("cancel_matchmaking", handle_cancel_matchmaking)

    return sio
