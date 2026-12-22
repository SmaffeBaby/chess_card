use chess_core::{Game, cards::Rank};
use database::FriendRoom;
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Default, Serialize)]
pub struct Totals {
    games: usize,
    wins: usize,
    losses: usize,
    draws: usize,
    seconds: i64,
    estimated_games: usize,
    moves: usize,
    captures: usize,
    deaths: usize,
    restored: usize,
    checks: usize,
    opponent_checks: usize,
    rampages: usize,
    shuffles: u32,
}

#[derive(Default, Serialize)]
struct PieceRecord {
    moves: usize,
    kills: usize,
    deaths: usize,
    appearances: usize,
}

#[derive(Default, Serialize)]
struct ModeRecord {
    totals: Totals,
    pieces: BTreeMap<char, PieceRecord>,
    cards: BTreeMap<String, usize>,
}

#[derive(Default, Serialize)]
struct Sector {
    player: usize,
    opponents: usize,
}

#[derive(Default, Serialize)]
struct Pressure {
    samples: usize,
    queenside: Sector,
    center: Sector,
    kingside: Sector,
}

#[derive(Serialize)]
struct KillRecord {
    room_id: String,
    mode: String,
    piece: String,
    start_square: String,
    kills: usize,
}

#[derive(Serialize)]
struct MatchRecord {
    id: String,
    mode: String,
    opponent: String,
    color: &'static str,
    result: &'static str,
    outcome: String,
    started_at: Option<String>,
    finished_at: Option<String>,
    duration_seconds: Option<i64>,
    timing_estimated: bool,
    moves: usize,
    shuffles: u32,
}

#[derive(Default, Serialize)]
pub struct ProfileStats {
    totals: Totals,
    modes: BTreeMap<String, ModeRecord>,
    pieces: BTreeMap<char, PieceRecord>,
    cards: BTreeMap<String, usize>,
    pressure: Pressure,
    best_kills: Option<KillRecord>,
    history: Vec<MatchRecord>,
}

fn result(outcome: &str, white: bool) -> &'static str {
    if outcome.contains("Победили белые") {
        if white { "win" } else { "loss" }
    } else if outcome.contains("Победили чёрные") {
        if white { "loss" } else { "win" }
    } else {
        "draw"
    }
}

fn rank_name(rank: Rank) -> &'static str {
    match rank {
        Rank::Two => "2",
        Rank::Three => "3",
        Rank::Four => "4",
        Rank::J => "J",
        Rank::Q => "Q",
        Rank::K => "K",
        Rank::A => "A",
    }
}

impl Totals {
    fn add_result(&mut self, result: &str, room: &FriendRoom) {
        self.games += 1;
        match result {
            "win" => self.wins += 1,
            "loss" => self.losses += 1,
            _ => self.draws += 1,
        }
        self.seconds += room.duration_seconds.unwrap_or_default();
        self.estimated_games += usize::from(room.timing_estimated);
    }
}

impl Sector {
    fn add(&mut self, white: bool, w: usize, b: usize) {
        let (player, opp) = if white { (w, b) } else { (b, w) };
        self.player += player;
        self.opponents += opp;
    }
}

pub fn calculate(rooms: &[FriendRoom], user: &str) -> Result<ProfileStats, serde_json::Error> {
    let mut profile = ProfileStats::default();
    for mode in ["classic", "28card", "7hands"] {
        profile.modes.insert(mode.into(), ModeRecord::default());
    }
    for room in rooms {
        if !room.finished || room.white_id.is_none() || room.black_id.is_none() {
            continue;
        }
        let white = room.white_id.as_deref() == Some(user);
        if !white && room.black_id.as_deref() != Some(user) {
            continue;
        }
        let game: Game = serde_json::from_str(&room.state)?;
        let view = game.view();
        let Some(outcome) = view.outcome else {
            continue;
        };
        let Some(stats) = view.classic_stats else {
            continue;
        };
        let result = result(&outcome, white);
        let mode = profile.modes.entry(room.mode.clone()).or_default();
        let (side, opponent_side) = if white {
            (&stats.comparison.white, &stats.comparison.black)
        } else {
            (&stats.comparison.black, &stats.comparison.white)
        };
        let shuffles = view
            .player_decks
            .as_ref()
            .map_or(view.shuffle_count, |decks| {
                if white {
                    decks.white.shuffle_count
                } else {
                    decks.black.shuffle_count
                }
            });
        let moves: usize = side.moves_by_role.values().sum();
        for total in [&mut profile.totals, &mut mode.totals] {
            total.add_result(result, room);
            total.moves += moves;
            total.captures += side.captures;
            total.deaths += opponent_side.captures;
            total.restored += side.restored;
            total.checks += side.checks;
            total.opponent_checks += opponent_side.checks;
            total.rampages += side.rampages;
            total.shuffles += shuffles;
        }
        for (&role, &moves) in &side.moves_by_role {
            profile.pieces.entry(role).or_default().moves += moves;
            mode.pieces.entry(role).or_default().moves += moves;
        }
        for piece in stats.pieces.iter().filter(|piece| {
            piece
                .initial_piece
                .starts_with(if white { 'w' } else { 'b' })
        }) {
            let role = piece.initial_piece.chars().nth(1).unwrap_or('P');
            for record in [
                profile.pieces.entry(role).or_default(),
                mode.pieces.entry(role).or_default(),
            ] {
                record.kills += piece.kills;
                record.deaths += piece.deaths;
                record.appearances += 1;
            }
            if piece.kills > profile.best_kills.as_ref().map_or(0, |best| best.kills) {
                profile.best_kills = Some(KillRecord {
                    room_id: room.id.clone(),
                    mode: room.mode.clone(),
                    piece: piece.piece.clone(),
                    start_square: piece.start_square.clone(),
                    kills: piece.kills,
                });
            }
        }
        for card in &side.cards {
            *profile
                .cards
                .entry(rank_name(card.rank).into())
                .or_default() += card.plays;
            *mode.cards.entry(rank_name(card.rank).into()).or_default() += card.plays;
        }
        profile.pressure.samples += stats.pressure.samples;
        profile.pressure.queenside.add(
            white,
            stats.pressure.queenside.white,
            stats.pressure.queenside.black,
        );
        profile.pressure.center.add(
            white,
            stats.pressure.center.white,
            stats.pressure.center.black,
        );
        profile.pressure.kingside.add(
            white,
            stats.pressure.kingside.white,
            stats.pressure.kingside.black,
        );
        profile.history.push(MatchRecord {
            id: room.id.clone(),
            mode: room.mode.clone(),
            opponent: (if white {
                &room.black_name
            } else {
                &room.white_name
            })
            .clone()
            .unwrap_or_else(|| "Игрок".into()),
            color: if white { "white" } else { "black" },
            result,
            outcome,
            started_at: room.started_at.clone(),
            finished_at: room.finished_at.clone(),
            duration_seconds: room.duration_seconds,
            timing_estimated: room.timing_estimated,
            moves,
            shuffles,
        });
    }
    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;
    use chess_core::GameMode;

    fn room(
        id: &str,
        game: &Game,
        white: &str,
        black: &str,
        finished: bool,
        estimated: bool,
    ) -> FriendRoom {
        FriendRoom {
            id: id.into(),
            creator_id: white.into(),
            white_id: Some(white.into()),
            black_id: Some(black.into()),
            white_name: Some(white.into()),
            black_name: Some(black.into()),
            state: serde_json::to_string(game).unwrap(),
            mode: serde_json::to_value(game.view().mode)
                .unwrap()
                .as_str()
                .unwrap()
                .into(),
            revision: 1,
            finished,
            takeback_requested_by: None,
            updated_at: "2026-01-01T10:00:00Z".into(),
            started_at: Some("2026-01-01T09:00:00Z".into()),
            finished_at: finished.then(|| "2026-01-01T10:00:00Z".into()),
            expires_at: None,
            duration_seconds: finished.then_some(3600),
            timing_estimated: estimated,
        }
    }

    #[test]
    fn counts_only_completed_participant_games_and_orients_pressure_to_player() {
        let mut game = Game::new(GameMode::Classic);
        for uci in ["f2f3", "e7e5", "g2g4", "d8h4"] {
            game.play(uci, false).unwrap();
        }
        let view = game.view();
        let pressure = view.classic_stats.unwrap().pressure;
        let finished = room("1", &game, "other", "me", true, false);
        let not_finished = room("2", &game, "other", "me", false, false);
        let foreign = room("3", &game, "other", "someone", true, true);
        let mut card_game = Game::new(GameMode::SevenHands);
        card_game.resign("white").unwrap();
        let loss = room("4", &card_game, "me", "other", true, true);
        let profile = calculate(&[finished, not_finished, foreign, loss], "me").unwrap();
        assert_eq!(
            (
                profile.totals.games,
                profile.totals.wins,
                profile.totals.losses
            ),
            (2, 1, 1)
        );
        assert_eq!(profile.totals.seconds, 7200);
        assert_eq!(profile.totals.estimated_games, 1);
        assert_eq!(profile.totals.moves, 2);
        assert_eq!(profile.totals.checks, 1);
        assert_eq!(profile.pieces.get(&'Q').unwrap().moves, 1);
        assert_eq!(profile.pressure.center.player, pressure.center.black);
        assert_eq!(profile.pressure.center.opponents, pressure.center.white);
        assert_eq!(profile.history.len(), 2);
        assert_eq!(profile.modes["classic"].totals.wins, 1);
        assert_eq!(profile.modes["7hands"].totals.losses, 1);
    }
}
