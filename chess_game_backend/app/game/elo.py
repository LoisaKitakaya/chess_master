"""Standard FIDE Elo rating calculations for ranked PvP matches."""


def expected_score(rating_a: int, rating_b: int) -> float:
    """Return expected match score (0.0 to 1.0) for player A against player B."""
    return float(1.0 / (1.0 + 10.0 ** ((rating_b - rating_a) / 400.0)))


def k_factor(games_played: int, rating: int) -> int:
    """Choose K-factor: 32 for provisional (<30 games), 24 standard, 16 master (2200+)."""
    if games_played < 30:
        return 32
    if rating >= 2200:
        return 16
    return 24


def calculate_elo_changes(
    white_elo: int,
    black_elo: int,
    result: str,
    white_games: int = 0,
    black_games: int = 0,
) -> tuple[int, int]:
    """Compute new (white_elo, black_elo) after a completed ranked game."""
    if result == "1-0":
        score_w, score_b = 1.0, 0.0
    elif result == "0-1":
        score_w, score_b = 0.0, 1.0
    elif result == "1/2-1/2":
        score_w, score_b = 0.5, 0.5
    else:
        return white_elo, black_elo

    exp_w = expected_score(white_elo, black_elo)
    exp_b = 1.0 - exp_w

    delta_w = round(k_factor(white_games, white_elo) * (score_w - exp_w))
    delta_b = round(k_factor(black_games, black_elo) * (score_b - exp_b))

    new_white = max(100, white_elo + delta_w)
    new_black = max(100, black_elo + delta_b)
    return new_white, new_black
