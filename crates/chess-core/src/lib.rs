use shakmaty::{CastlingMode, Chess, EnPassantMode, Position, fen::Fen, uci::UciMove};

#[derive(Default)]
pub struct Board(Chess);
impl Board {
    pub fn fen(&self) -> String {
        Fen::from_position(&self.0, EnPassantMode::Legal).to_string()
    }
    pub fn legal_moves(&self) -> Vec<String> {
        self.0
            .legal_moves()
            .iter()
            .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
            .collect()
    }
    pub fn play(&mut self, uci: &str) -> Result<(), String> {
        let uci: UciMove = uci.parse().map_err(|_| "Некорректный UCI".to_string())?;
        let m = uci
            .to_move(&self.0)
            .map_err(|_| "Нелегальный ход".to_string())?;
        self.0.play_unchecked(m);
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn board_from_fen(fen: &str) -> Board {
        Board(
            fen.parse::<Fen>()
                .unwrap()
                .into_position(CastlingMode::Standard)
                .unwrap(),
        )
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
