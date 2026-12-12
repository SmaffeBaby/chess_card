use shakmaty::{Chess, EnPassantMode, Position, fen::Fen, uci::UciMove};

#[derive(Default)]
pub struct Board(Chess);
impl Board {
    pub fn fen(&self) -> String {
        Fen::from_position(&self.0, EnPassantMode::Legal).to_string()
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
