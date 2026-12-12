use serde::{Deserialize, Serialize};
#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ClientMessage {
    Move { uci: String },
    Reset,
    Undo,
    Redo,
    Ping,
}
#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ServerMessage {
    Position {
        fen: String,
        legal_moves: Vec<String>,
        can_undo: bool,
        can_redo: bool,
    },
    Error {
        message: String,
    },
    Pong,
}
