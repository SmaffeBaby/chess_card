use serde::Serialize;
use shakmaty::{
    CastlingMode, Chess, Color, EnPassantMode, Position, Role, Square, fen::Fen, uci::UciMove,
};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TacticalKind {
    Mate,
    Check,
    Capture,
    Escape,
}

#[derive(Serialize)]
pub struct TacticalMove {
    pub uci: String,
    pub kind: TacticalKind,
    pub capture: Option<char>,
    pub recapturable: bool,
}

pub(crate) fn tactical_moves(position: &Chess) -> Vec<TacticalMove> {
    let in_check = position.is_check();
    let mut tactics = Vec::new();
    for m in position.legal_moves() {
        let mut next = position.clone();
        next.play_unchecked(m);
        let kind = if next.is_checkmate() {
            TacticalKind::Mate
        } else if next.is_check() {
            TacticalKind::Check
        } else if m.is_capture() {
            TacticalKind::Capture
        } else if in_check {
            TacticalKind::Escape
        } else {
            continue;
        };
        let uci = UciMove::from_move(m, CastlingMode::Standard).to_string();
        let target = uci[2..4].parse::<Square>().unwrap();
        let recapturable = next.legal_moves().iter().any(|reply| {
            if reply.is_en_passant() {
                Square::from_coords(reply.to().file(), reply.from().unwrap().rank()) == target
            } else {
                reply.is_capture() && reply.to() == target
            }
        });
        tactics.push(TacticalMove {
            uci,
            kind,
            capture: m.capture().map(Role::char),
            recapturable,
        });
    }
    tactics.sort_by_key(|tactic| (tactic.kind, tactic.recapturable));
    tactics
}

pub(crate) fn outcome<'a>(
    position: &Chess,
    past: impl Iterator<Item = &'a Chess>,
) -> Option<String> {
    if position.is_checkmate() {
        return Some(
            if position.turn() == Color::White {
                "Мат. Победили чёрные."
            } else {
                "Мат. Победили белые."
            }
            .into(),
        );
    }
    if position.is_stalemate() {
        return Some("Пат. Ничья.".into());
    }
    if position.is_insufficient_material() {
        return Some("Ничья. Недостаточно материала для мата.".into());
    }
    if position.halfmoves() >= 100 {
        return Some("Ничья по правилу 50 ходов.".into());
    }
    let key = repetition_key(position);
    if past
        .filter(|previous| repetition_key(previous) == key)
        .take(2)
        .count()
        == 2
    {
        return Some("Ничья. Троекратное повторение позиции.".into());
    }
    None
}

fn repetition_key(position: &Chess) -> String {
    Fen::from_position(position, EnPassantMode::Legal)
        .to_string()
        .split_whitespace()
        .take(4)
        .collect::<Vec<_>>()
        .join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn position(fen: &str) -> Chess {
        fen.parse::<Fen>()
            .unwrap()
            .into_position(CastlingMode::Standard)
            .unwrap()
    }

    #[test]
    fn tactics_identify_black_mate_in_one_and_captures() {
        let board = position("rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2");
        let tactics = tactical_moves(&board);
        assert!(
            tactics
                .iter()
                .any(|mv| mv.uci == "d8h4" && mv.kind == TacticalKind::Mate)
        );
        let board = position("4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1");
        assert!(tactical_moves(&board).iter().any(|mv| mv.uci == "d4e3"
            && mv.kind == TacticalKind::Capture
            && mv.capture == Some('p')
            && !mv.recapturable));
        let board = position("4k3/8/8/8/8/r7/P7/R3K3 b - - 0 1");
        assert!(
            tactical_moves(&board)
                .iter()
                .any(|mv| mv.uci == "a3a2" && mv.recapturable)
        );
    }

    #[test]
    fn tactics_include_legal_escapes_from_check() {
        let board = position("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1");
        assert!(board.is_check());
        let moves = tactical_moves(&board);
        assert_eq!(moves.len(), board.legal_moves().len());
        assert!(moves.iter().all(|mv| mv.kind == TacticalKind::Escape));
    }
}
