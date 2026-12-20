use shakmaty::{Chess, Color, EnPassantMode, Position, fen::Fen};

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
