use shakmaty::{CastlingMode, Chess, EnPassantMode, Position, fen::Fen, uci::UciMove};
pub mod cards;
mod classic;
mod classic_stats;
mod game;
pub use game::{Game, GameView, SeriesConfirmation, SeriesEndReason};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum GameMode {
    #[default]
    #[serde(rename = "28card")]
    Cards,
    #[serde(rename = "7hands")]
    SevenHands,
    #[serde(rename = "classic")]
    Classic,
}

#[derive(Default)]
pub struct Board {
    position: Chess,
    past: Vec<Chess>,
    future: Vec<Chess>,
}
impl Board {
    pub fn fen(&self) -> String {
        Fen::from_position(&self.position, EnPassantMode::Legal).to_string()
    }
    pub fn legal_moves(&self) -> Vec<String> {
        self.position
            .legal_moves()
            .iter()
            .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
            .collect()
    }
    pub fn play(&mut self, uci: &str) -> Result<(), String> {
        let uci: UciMove = uci.parse().map_err(|_| "Некорректный UCI".to_string())?;
        let m = uci
            .to_move(&self.position)
            .map_err(|_| "Нелегальный ход".to_string())?;
        self.past.push(self.position.clone());
        self.future.clear();
        self.position.play_unchecked(m);
        Ok(())
    }
    pub fn can_undo(&self) -> bool {
        !self.past.is_empty()
    }
    pub fn can_redo(&self) -> bool {
        !self.future.is_empty()
    }
    pub fn undo(&mut self) {
        if let Some(position) = self.past.pop() {
            self.future
                .push(std::mem::replace(&mut self.position, position));
        }
    }
    pub fn redo(&mut self) {
        if let Some(position) = self.future.pop() {
            self.past
                .push(std::mem::replace(&mut self.position, position));
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn board_from_fen(fen: &str) -> Board {
        Board {
            position: fen
                .parse::<Fen>()
                .unwrap()
                .into_position(CastlingMode::Standard)
                .unwrap(),
            ..Default::default()
        }
    }
    #[test]
    fn history_boundaries_branching_and_reset() {
        let mut board = Board::default();
        let initial = board.fen();
        board.undo();
        board.redo();
        assert_eq!(board.fen(), initial);
        assert!(!board.can_undo() && !board.can_redo());
        board.play("e2e4").unwrap();
        let after_white = board.fen();
        board.play("e7e5").unwrap();
        let after_black = board.fen();
        board.undo();
        assert_eq!(board.fen(), after_white);
        assert!(board.can_undo() && board.can_redo());
        assert!(board.play("e2e5").is_err());
        assert!(board.can_redo());
        board.undo();
        assert_eq!(board.fen(), initial);
        assert!(!board.can_undo());
        board.redo();
        board.redo();
        assert_eq!(board.fen(), after_black);
        assert!(!board.can_redo());
        board.undo();
        board.play("c7c5").unwrap();
        assert!(!board.can_redo());
        let branch = board.fen();
        board.redo();
        assert_eq!(board.fen(), branch);
        board = Board::default();
        assert_eq!(board.fen(), initial);
        assert!(!board.can_undo() && !board.can_redo());
    }
    #[test]
    fn history_restores_special_moves_and_legal_moves() {
        for (fen, uci) in [
            ("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1g1"),
            ("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", "e5d6"),
            ("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8q"),
        ] {
            let mut board = board_from_fen(fen);
            let initial = board.fen();
            let initial_moves = board.legal_moves();
            board.play(uci).unwrap();
            let next = board.fen();
            let next_moves = board.legal_moves();
            board.undo();
            assert_eq!(board.fen(), initial);
            assert_eq!(board.legal_moves(), initial_moves);
            board.redo();
            assert_eq!(board.fen(), next);
            assert_eq!(board.legal_moves(), next_moves);
        }
    }
    #[test]
    fn legal_moves_follow_turn_and_are_playable() {
        let mut board = Board::default();
        let moves = board.legal_moves();
        assert_eq!(moves.len(), 20);
        assert!(moves.contains(&"e2e4".into()));
        assert!(moves.contains(&"g1f3".into()));
        assert!(!moves.contains(&"e7e5".into()));
        for uci in moves {
            Board::default().play(&uci).unwrap();
        }
        board.play("e2e4").unwrap();
        assert!(board.legal_moves().contains(&"e7e5".into()));
        assert!(!board.legal_moves().contains(&"d2d4".into()));
    }
    #[test]
    fn legal_moves_respect_pins_and_special_moves() {
        let pinned = board_from_fen("4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1");
        assert!(!pinned.legal_moves().contains(&"e2d2".into()));
        assert!(pinned.legal_moves().contains(&"e2e8".into()));

        let castling = board_from_fen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
        assert!(castling.legal_moves().contains(&"e1g1".into()));
        assert!(castling.legal_moves().contains(&"e1c1".into()));

        let en_passant = board_from_fen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
        assert!(en_passant.legal_moves().contains(&"e5d6".into()));

        let promotion = board_from_fen("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
        for piece in ['q', 'r', 'b', 'n'] {
            assert!(promotion.legal_moves().contains(&format!("a7a8{piece}")));
        }
        let checkmate = board_from_fen("7k/6Q1/6K1/8/8/8/8/8 b - - 0 1");
        assert!(checkmate.legal_moves().is_empty());
    }
    #[test]
    fn validates_turn_and_preserves_state_on_failure() {
        let mut b = Board::default();
        let initial = b.fen();
        assert!(b.play("e2e5").is_err());
        assert_eq!(b.fen(), initial);
        b.play("e2e4").unwrap();
        assert!(
            b.fen()
                .starts_with("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b")
        );
        assert!(b.play("d2d4").is_err());
        b.play("e7e5").unwrap();
    }
}
