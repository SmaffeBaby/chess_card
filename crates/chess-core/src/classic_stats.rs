use std::collections::{BTreeMap, HashMap};

use serde::Serialize;
use shakmaty::{Board, Chess, Color, Piece, Position, Role, Square, uci::UciMove};

use crate::{GameMode, cards::Rank, game::HistoryAction};

#[derive(Serialize)]
pub struct PieceStats {
    pub start_square: String,
    pub initial_piece: String,
    pub piece: String,
    pub square: Option<String>,
    pub moves: usize,
    pub kills: usize,
    pub streak: usize,
    pub deaths: usize,
    pub captured_value: i32,
    pub pawn_distance: u32,
    pub checkmate: bool,
}

#[derive(Serialize)]
pub struct MaterialPoint {
    pub index: usize,
    pub balance: i32,
}

#[derive(Serialize)]
pub struct CaptureEvent {
    pub index: usize,
    pub piece: String,
    pub square: String,
    pub kills: usize,
    pub streak: usize,
    pub first_blood: bool,
}

#[derive(Serialize)]
pub struct ClassicStats {
    pub pieces: Vec<PieceStats>,
    pub material: Vec<MaterialPoint>,
    pub last_capture: Option<CaptureEvent>,
    pub comparison: PlayerComparison,
    pub pressure: BoardPressure,
}

#[derive(Default, Serialize)]
pub struct PlayerComparison {
    pub white: SideStats,
    pub black: SideStats,
}

impl PlayerComparison {
    fn side_mut(&mut self, color: Color) -> &mut SideStats {
        if color == Color::White {
            &mut self.white
        } else {
            &mut self.black
        }
    }
}

#[derive(Default, Serialize)]
pub struct SideStats {
    pub checks: usize,
    pub captures: usize,
    pub restored: usize,
    pub rampages: usize,
    pub moves_by_role: BTreeMap<char, usize>,
    pub cards: Vec<CardPerformance>,
}

#[derive(Serialize)]
pub struct CardPerformance {
    pub rank: Rank,
    pub plays: usize,
    pub points: i32,
}

impl SideStats {
    fn card_mut(&mut self, rank: Rank) -> &mut CardPerformance {
        let index = self.cards.iter().position(|card| card.rank == rank);
        if let Some(index) = index {
            return &mut self.cards[index];
        }
        self.cards.push(CardPerformance {
            rank,
            plays: 0,
            points: 0,
        });
        self.cards.last_mut().unwrap()
    }
}

#[derive(Default, Serialize)]
pub struct SectorPressure {
    pub white: usize,
    pub black: usize,
}

#[derive(Default, Serialize)]
pub struct BoardPressure {
    pub samples: usize,
    pub queenside: SectorPressure,
    pub center: SectorPressure,
    pub kingside: SectorPressure,
}

impl BoardPressure {
    fn record(&mut self, board: &Board) {
        self.samples += 1;
        let occupied = board.occupied();
        // Count each square once per side and position, even when several pieces attack it.
        for square in Square::ALL {
            let sector = match square.file() as u8 {
                0..=2 => &mut self.queenside,
                3..=4 => &mut self.center,
                _ => &mut self.kingside,
            };
            sector.white += usize::from(board.attacks_to(square, Color::White, occupied).any());
            sector.black += usize::from(board.attacks_to(square, Color::Black, occupied).any());
        }
    }
}

fn piece_code(piece: Piece) -> String {
    format!(
        "{}{}",
        if piece.color == Color::White {
            'w'
        } else {
            'b'
        },
        piece.role.upper_char()
    )
}

impl PieceStats {
    fn new(square: Square, piece: Piece) -> Self {
        Self {
            start_square: square.to_string(),
            initial_piece: piece_code(piece),
            piece: piece_code(piece),
            square: Some(square.to_string()),
            moves: 0,
            kills: 0,
            streak: 0,
            deaths: 0,
            captured_value: 0,
            pawn_distance: 0,
            checkmate: false,
        }
    }
}

fn value(role: Role) -> i32 {
    match role {
        Role::Pawn => 1,
        Role::Knight | Role::Bishop => 3,
        Role::Rook => 5,
        Role::Queen => 9,
        Role::King => 0,
    }
}

fn material(position: &Chess) -> i32 {
    Square::ALL
        .iter()
        .filter_map(|&square| position.board().piece_at(square))
        .map(|piece| value(piece.role) * if piece.color == Color::White { 1 } else { -1 })
        .sum()
}

// Derive identities from the existing position history, including games saved before stats existed.
pub(crate) fn calculate<'a>(
    states: impl Iterator<Item = (&'a Chess, Option<&'a HistoryAction>)>,
    mode: GameMode,
    card_mate: bool,
) -> ClassicStats {
    let mut stats = ClassicStats {
        pieces: Vec::new(),
        material: Vec::new(),
        last_capture: None,
        comparison: PlayerComparison::default(),
        pressure: BoardPressure::default(),
    };
    let mut states = states.enumerate();
    let Some((_, (mut before, _))) = states.next() else {
        return stats;
    };
    let mut occupied = HashMap::new();
    for square in Square::ALL {
        if let Some(piece) = before.board().piece_at(square) {
            occupied.insert(square, stats.pieces.len());
            stats.pieces.push(PieceStats::new(square, piece));
        }
    }
    stats.material.push(MaterialPoint {
        index: 0,
        balance: material(before),
    });
    let mut total_kills = 0;
    let mut captured = Vec::<usize>::new();
    let mut last_actor = None;
    let mut card_played = false;
    let mut last_card = None;
    for (index, (after, action)) in states {
        stats.last_capture = None;
        let Some(action) = action else {
            before = after;
            continue;
        };
        let (captured_role, restored_role, moved_role) = match action.kind.as_str() {
            "draw" | "redraw" => {
                card_played = false;
                before = after;
                continue;
            }
            "move" => {
                // The committed history stores coordinates, while the resulting board supplies any promotion.
                let from = action.from.as_deref().unwrap().parse::<Square>().unwrap();
                let to = action.to.as_deref().unwrap().parse::<Square>().unwrap();
                let mut uci = format!("{from}{to}");
                if before.board().piece_at(from).unwrap().role == Role::Pawn {
                    if let Some(piece) = after
                        .board()
                        .piece_at(to)
                        .filter(|piece| piece.role != Role::Pawn)
                    {
                        uci.push(piece.role.char());
                    }
                }
                let mv = uci.parse::<UciMove>().unwrap().to_move(before).unwrap();
                let mover = occupied.remove(&from).unwrap();
                let target = if mv.is_castle() {
                    let king = after.board().king_of(before.turn()).unwrap();
                    let rook = mv.to();
                    let rook_target = if king.file() > from.file() { "f" } else { "d" };
                    let rook_target = format!(
                        "{rook_target}{}",
                        if before.turn() == Color::White { 1 } else { 8 }
                    )
                    .parse::<Square>()
                    .unwrap();
                    let rook_id = occupied.remove(&rook).unwrap();
                    stats.pieces[rook_id].square = Some(rook_target.to_string());
                    occupied.insert(rook_target, rook_id);
                    king
                } else {
                    to
                };
                if let Some(role) = mv.capture() {
                    let victim = if mv.is_en_passant() {
                        Square::from_coords(to.file(), from.rank())
                    } else {
                        to
                    };
                    let victim_id = occupied.remove(&victim).unwrap();
                    stats.pieces[victim_id].deaths += 1;
                    stats.pieces[victim_id].streak = 0;
                    stats.pieces[victim_id].square = None;
                    captured.push(victim_id);
                    let attacker = &mut stats.pieces[mover];
                    attacker.kills += 1;
                    attacker.streak += 1;
                    if attacker.streak == 5 {
                        stats.comparison.side_mut(before.turn()).rampages += 1;
                    }
                    attacker.captured_value += value(role);
                    total_kills += 1;
                    stats.last_capture = Some(CaptureEvent {
                        index,
                        piece: piece_code(after.board().piece_at(target).unwrap()),
                        square: target.to_string(),
                        kills: attacker.kills,
                        streak: attacker.streak,
                        first_blood: total_kills == 1,
                    });
                }
                let piece = &mut stats.pieces[mover];
                piece.moves += 1;
                if mv.role() == Role::Pawn {
                    piece.pawn_distance += u32::from((from.rank() as u8).abs_diff(to.rank() as u8));
                }
                piece.piece = piece_code(after.board().piece_at(target).unwrap());
                piece.square = Some(target.to_string());
                piece.checkmate = mode == GameMode::Classic && after.is_checkmate();
                occupied.insert(target, mover);
                last_actor = Some(mover);
                (mv.capture(), None, Some(mv.role()))
            }
            "restore" => {
                let square = action.to.as_deref().unwrap().parse::<Square>().unwrap();
                let restored = after.board().piece_at(square).unwrap();
                let code = piece_code(restored);
                // The game restores the earliest captured piece of the requested color and role.
                let id = if let Some(index) = captured
                    .iter()
                    .position(|&id| stats.pieces[id].piece == code)
                {
                    captured.remove(index)
                } else {
                    // Custom positions may begin with pieces already in the captured inventory.
                    let id = stats.pieces.len();
                    let mut piece = PieceStats::new(square, restored);
                    piece.deaths = 1;
                    stats.pieces.push(piece);
                    id
                };
                stats.pieces[id].square = Some(square.to_string());
                occupied.insert(square, id);
                last_actor = Some(id);
                (None, Some(restored.role), None)
            }
            _ => {
                before = after;
                continue;
            }
        };
        let color = before.turn();
        let checking = after.turn() != color && after.is_check();
        let side = stats.comparison.side_mut(color);
        side.checks += usize::from(checking);
        side.captures += usize::from(captured_role.is_some());
        side.restored += usize::from(restored_role.is_some());
        if let Some(role) = moved_role {
            *side.moves_by_role.entry(role.upper_char()).or_default() += 1;
        }
        if let Some(card) = action.card {
            let performance = side.card_mut(card.rank);
            if !card_played {
                performance.plays += 1;
                card_played = true;
            }
            performance.points += captured_role.map_or(0, value)
                + restored_role.map_or(0, value)
                + i32::from(checking);
            last_card = Some((color, card.rank));
        }
        stats.pressure.record(after.board());
        stats.material.push(MaterialPoint {
            index,
            balance: material(after),
        });
        before = after;
    }
    // In card modes a seemingly mated king may still be saved by the next card.
    if card_mate {
        if let Some(id) = last_actor {
            stats.pieces[id].checkmate = true;
        }
        if let Some((color, rank)) = last_card {
            stats.comparison.side_mut(color).card_mut(rank).points += 10;
        }
    }
    stats
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sector_pressure_counts_distinct_controlled_squares_over_positions() {
        let mut board = Board::empty();
        for (square, color, role) in [
            (Square::D4, Color::White, Role::Rook),
            (Square::E2, Color::White, Role::Knight),
            (Square::H8, Color::Black, Role::Rook),
        ] {
            board.set_piece_at(square, Piece { color, role });
        }
        let mut pressure = BoardPressure::default();
        assert_eq!(pressure.samples, 0);
        pressure.record(&board);
        // f4 is controlled by both white pieces, but counts only once for white.
        assert_eq!(
            (
                pressure.queenside.white,
                pressure.center.white,
                pressure.kingside.white
            ),
            (5, 9, 5)
        );
        assert_eq!(
            (
                pressure.queenside.black,
                pressure.center.black,
                pressure.kingside.black
            ),
            (3, 2, 9)
        );
        pressure.record(&board);
        assert_eq!(pressure.samples, 2);
        assert_eq!((pressure.center.white, pressure.center.black), (18, 4));
    }
}
