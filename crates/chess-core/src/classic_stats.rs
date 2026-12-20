use std::collections::HashMap;

use serde::Serialize;
use shakmaty::{Chess, Color, Piece, Position, Role, Square, uci::UciMove};

use crate::game::HistoryAction;

#[derive(Serialize)]
pub struct PieceStats {
    pub start_square: String,
    pub initial_piece: String,
    pub piece: String,
    pub square: Option<String>,
    pub kills: usize,
    pub deaths: usize,
    pub captured_value: i32,
    pub pawn_distance: u8,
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
    pub first_blood: bool,
}

#[derive(Serialize)]
pub struct ClassicStats {
    pub pieces: Vec<PieceStats>,
    pub material: Vec<MaterialPoint>,
    pub last_capture: Option<CaptureEvent>,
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
) -> ClassicStats {
    let mut stats = ClassicStats {
        pieces: Vec::new(),
        material: Vec::new(),
        last_capture: None,
    };
    let mut states = states.enumerate();
    let Some((_, (mut before, _))) = states.next() else {
        return stats;
    };
    let mut occupied = HashMap::new();
    for square in Square::ALL {
        if let Some(piece) = before.board().piece_at(square) {
            occupied.insert(square, stats.pieces.len());
            stats.pieces.push(PieceStats {
                start_square: square.to_string(),
                initial_piece: piece_code(piece),
                piece: piece_code(piece),
                square: Some(square.to_string()),
                kills: 0,
                deaths: 0,
                captured_value: 0,
                pawn_distance: 0,
                checkmate: false,
            });
        }
    }
    stats.material.push(MaterialPoint {
        index: 0,
        balance: material(before),
    });
    let mut total_kills = 0;
    for (index, (after, action)) in states {
        stats.last_capture = None;
        if let Some(action) = action.filter(|action| action.kind == "move") {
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
                stats.pieces[victim_id].square = None;
                let attacker = &mut stats.pieces[mover];
                attacker.kills += 1;
                attacker.captured_value += value(role);
                total_kills += 1;
                stats.last_capture = Some(CaptureEvent {
                    index,
                    piece: piece_code(after.board().piece_at(target).unwrap()),
                    square: target.to_string(),
                    kills: attacker.kills,
                    first_blood: total_kills == 1,
                });
            }
            let piece = &mut stats.pieces[mover];
            if mv.role() == Role::Pawn {
                piece.pawn_distance += (from.rank() as u8).abs_diff(to.rank() as u8);
            }
            piece.piece = piece_code(after.board().piece_at(target).unwrap());
            piece.square = Some(target.to_string());
            piece.checkmate = after.is_checkmate();
            occupied.insert(target, mover);
            stats.material.push(MaterialPoint {
                index,
                balance: material(after),
            });
        }
        before = after;
    }
    stats
}
