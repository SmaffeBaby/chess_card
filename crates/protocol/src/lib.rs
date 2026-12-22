use serde::{Deserialize, Serialize};
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMessage {
    Move {
        uci: String,
        #[serde(default)]
        confirm_check: bool,
    },
    DrawCard,
    RedrawCard,
    ExchangeHand {
        cards: Vec<chess_core::cards::Card>,
    },
    PlayHandCard {
        card: chess_core::cards::Card,
    },
    EndSeries,
    Restore {
        role: String,
        square: String,
    },
    Reset,
    Resign,
    Undo,
    Redo,
    Seek {
        index: usize,
    },
    RequestTakeback,
    RespondTakeback {
        accept: bool,
    },
    CancelTakeback,
    Ping,
}
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage {
    Position {
        #[serde(flatten)]
        game: chess_core::GameView,
    },
    CheckConfirmation {
        uci: String,
        forfeited_moves: u8,
        reason: chess_core::SeriesEndReason,
    },
    Error {
        message: String,
    },
    Pong,
}
