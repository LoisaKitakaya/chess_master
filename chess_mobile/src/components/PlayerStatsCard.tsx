import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "../context/ThemeContext";
import type { UserStatsResponse } from "../types/api";
import { avatarColorForName, getInitials } from "../utils/formatting";

interface PlayerStatsCardProps {
  stats: UserStatsResponse;
}

export const PlayerStatsCard: React.FC<PlayerStatsCardProps> = ({ stats }) => {
  const { theme } = useTheme();
  const { user } = stats;
  const totalWDL = Math.max(1, user.wins + user.draws + user.losses);
  const winPct = (user.wins / totalWDL) * 100;
  const drawPct = (user.draws / totalWDL) * 100;
  const lossPct = (user.losses / totalWDL) * 100;

  return (
    <View style={styles.wrap}>
      {/* Identity Card */}
      <View
        style={[
          styles.card,
          styles.profileRow,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View
          style={[
            styles.avatar,
            { backgroundColor: avatarColorForName(user.username) },
          ]}
        >
          <Text style={styles.avatarText}>{getInitials(user.username)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.username, { color: theme.text }]}>
            {user.username}
          </Text>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: theme.primary }]}>
              <Text style={styles.badgeText}>
                Elo {user.elo.toLocaleString("en-US")}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: theme.secondary }]}>
              <Text style={styles.badgeText}>{user.rank}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* W / D / L Summary + Visual Distribution Bar */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Record Breakdown
        </Text>
        <View style={styles.statGrid}>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.success }]}>
              {user.wins}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Wins
            </Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.warning }]}>
              {user.draws}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Draws
            </Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.error }]}>
              {user.losses}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Losses
            </Text>
          </View>
        </View>

        <View
          style={[styles.barTrack, { backgroundColor: theme.surfaceAlt }]}
        >
          {user.wins > 0 ? (
            <View
              style={{
                width: `${winPct}%`,
                backgroundColor: theme.success,
                height: "100%",
              }}
            />
          ) : null}
          {user.draws > 0 ? (
            <View
              style={{
                width: `${drawPct}%`,
                backgroundColor: theme.warning,
                height: "100%",
              }}
            />
          ) : null}
          {user.losses > 0 ? (
            <View
              style={{
                width: `${lossPct}%`,
                backgroundColor: theme.error,
                height: "100%",
              }}
            />
          ) : null}
        </View>
      </View>

      {/* Games Played & Win Rates */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Games & Win Rates
        </Text>
        <View style={styles.statGrid}>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.text }]}>
              {stats.total_games_played}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Total ({stats.general_win_rate.toFixed(1)}%)
            </Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.secondary }]}>
              {stats.total_standard_games_played}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Casual ({stats.standard_win_rate.toFixed(1)}%)
            </Text>
          </View>
          <View style={styles.statCell}>
            <Text style={[styles.statValue, { color: theme.primary }]}>
              {stats.total_ranked_games_played}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textMuted }]}>
              Ranked ({stats.ranked_win_rate.toFixed(1)}%)
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    gap: 12,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
  },
  username: {
    fontSize: 22,
    fontWeight: "800",
  },
  badgeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  statGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  statCell: {
    flex: 1,
    alignItems: "center",
  },
  statValue: {
    fontSize: 24,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "600",
  },
  barTrack: {
    height: 10,
    borderRadius: 5,
    overflow: "hidden",
    flexDirection: "row",
  },
});
