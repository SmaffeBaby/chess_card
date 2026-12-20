use crate::{
    GameMode,
    cards::{Card, Deck, Rank},
};
use serde::{Deserialize, Serialize};
use shakmaty::{
    Board, CastlingMode, Chess, Color, EnPassantMode, FromSetup, Piece, Position, Role, Square,
    fen::Fen, uci::UciMove,
};

#[derive(Clone, Serialize, Deserialize)]
struct State {
    #[serde(
        serialize_with = "serialize_position",
        deserialize_with = "deserialize_position"
    )]
    position: Chess,
    deck: Deck,
    active: Option<Card>,
    remaining: u8,
    #[serde(with = "captured_serde")]
    captured: Vec<Piece>,
    outcome: Option<String>,
    #[serde(with = "owner_serde")]
    active_owner: Option<Color>,
    discarded: Vec<DiscardedCard>,
    event: Option<HistoryAction>,
}

impl Default for State {
    fn default() -> Self {
        Self {
            position: Chess::default(),
            deck: Deck::default(),
            active: None,
            remaining: 0,
            captured: Vec::new(),
            outcome: None,
            active_owner: None,
            discarded: Vec::new(),
            event: None,
        }
    }
}

#[derive(Default, Clone, Serialize, Deserialize)]
pub struct Game {
    #[serde(default)]
    mode: GameMode,
    state: State,
    past: Vec<State>,
    future: Vec<State>,
}

#[derive(Serialize)]
pub struct RestoreOption {
    pub role: String,
    pub square: String,
    pub piece: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DiscardedCard {
    pub card: Card,
    pub player: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct HistoryAction {
    pub player: String,
    pub card: Option<Card>,
    pub kind: String,
    pub label: String,
    pub from: Option<String>,
    pub to: Option<String>,
    pub forfeited_moves: u8,
}

#[derive(Serialize)]
pub struct HistoryEntry {
    pub index: usize,
    #[serde(flatten)]
    pub action: HistoryAction,
}

#[derive(Serialize)]
pub struct GameView {
    pub mode: GameMode,
    pub fen: String,
    pub legal_moves: Vec<String>,
    pub can_undo: bool,
    pub can_redo: bool,
    pub active_card: Option<Card>,
    pub moves_remaining: u8,
    pub deck_remaining: usize,
    pub discard_count: usize,
    pub last_discard: Option<Card>,
    pub shuffle_count: u32,
    pub can_draw: bool,
    pub in_check: bool,
    pub restore_options: Vec<RestoreOption>,
    pub outcome: Option<String>,
    pub danger_moves: Vec<String>,
    pub checked_king: Option<String>,
    pub remaining_cards: Vec<Card>,
    pub discarded_cards: Vec<DiscardedCard>,
    pub captured_pieces: Vec<String>,
    pub capture_moves: Vec<String>,
    pub tactical_moves: Vec<crate::classic::TacticalMove>,
    pub history: Vec<HistoryEntry>,
    pub history_index: usize,
    pub history_length: usize,
    pub classic_stats: Option<crate::classic_stats::ClassicStats>,
}

fn from_setup(setup: shakmaty::Setup) -> Result<Chess, String> {
    Chess::from_setup(setup, CastlingMode::Standard)
        .or_else(|e| e.ignore_impossible_check())
        .or_else(|e| e.ignore_too_much_material())
        .map_err(|_| "После действия король должен быть в безопасности".into())
}

fn serialize_position<S: serde::Serializer>(
    position: &Chess,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    serializer.serialize_str(&Fen::from_position(position, EnPassantMode::Always).to_string())
}
fn deserialize_position<'de, D: serde::Deserializer<'de>>(
    deserializer: D,
) -> Result<Chess, D::Error> {
    let fen = String::deserialize(deserializer)?
        .parse::<Fen>()
        .map_err(serde::de::Error::custom)?;
    from_setup(fen.into_setup()).map_err(serde::de::Error::custom)
}

mod owner_serde {
    use super::*;
    pub fn serialize<S: serde::Serializer>(
        color: &Option<Color>,
        serializer: S,
    ) -> Result<S::Ok, S::Error> {
        color.map(|c| c == Color::White).serialize(serializer)
    }
    pub fn deserialize<'de, D: serde::Deserializer<'de>>(
        deserializer: D,
    ) -> Result<Option<Color>, D::Error> {
        Ok(Option::<bool>::deserialize(deserializer)?
            .map(|white| if white { Color::White } else { Color::Black }))
    }
}
mod captured_serde {
    use super::*;
    pub fn serialize<S: serde::Serializer>(
        pieces: &[Piece],
        serializer: S,
    ) -> Result<S::Ok, S::Error> {
        pieces
            .iter()
            .map(|p| {
                format!(
                    "{}{}",
                    if p.color == Color::White { 'w' } else { 'b' },
                    p.role.upper_char()
                )
            })
            .collect::<Vec<_>>()
            .serialize(serializer)
    }
    pub fn deserialize<'de, D: serde::Deserializer<'de>>(
        deserializer: D,
    ) -> Result<Vec<Piece>, D::Error> {
        Vec::<String>::deserialize(deserializer)?
            .into_iter()
            .map(|code| {
                let bytes = code.as_bytes();
                if bytes.len() != 2 {
                    return Err(serde::de::Error::custom("invalid piece"));
                }
                let color = match bytes[0] {
                    b'w' => Color::White,
                    b'b' => Color::Black,
                    _ => return Err(serde::de::Error::custom("invalid color")),
                };
                let role = match bytes[1] {
                    b'P' => Role::Pawn,
                    b'N' => Role::Knight,
                    b'B' => Role::Bishop,
                    b'R' => Role::Rook,
                    b'Q' => Role::Queen,
                    b'K' => Role::King,
                    _ => return Err(serde::de::Error::custom("invalid role")),
                };
                Ok(Piece { color, role })
            })
            .collect()
    }
}

impl Game {
    pub fn new(mode: GameMode) -> Self {
        let mut game = Self {
            mode,
            ..Self::default()
        };
        if mode == GameMode::Classic {
            game.state.deck.draw.clear();
        }
        game
    }

    pub fn reset(&mut self) {
        *self = Self::new(self.mode);
    }

    pub fn resign_current(&mut self) -> Result<(), String> {
        self.resign(player_name(self.state.position.turn()))
    }

    pub fn resign(&mut self, player: &str) -> Result<(), String> {
        if self.state.outcome.is_some() {
            return Err("Партия завершена".into());
        }
        let (label, outcome) = match player {
            "white" => ("Белые сдались", "Белые сдались. Победили чёрные."),
            "black" => ("Чёрные сдались", "Чёрные сдались. Победили белые."),
            _ => return Err("Неизвестный цвет игрока".into()),
        };
        self.checkpoint();
        self.state.event = Some(HistoryAction {
            player: player.into(),
            card: None,
            kind: "resign".into(),
            label: label.into(),
            from: None,
            to: None,
            forfeited_moves: 0,
        });
        self.state.outcome = Some(outcome.into());
        self.finish_card();
        Ok(())
    }

    fn checkpoint(&mut self) {
        self.past.push(self.state.clone());
        self.future.clear();
    }
    fn finish_card(&mut self) {
        if let Some(card) = self.state.active.take() {
            self.state.deck.discard.push(card);
            let owner = self
                .state
                .active_owner
                .take()
                .expect("active card has an owner");
            self.state.discarded.push(DiscardedCard {
                card,
                player: if owner == Color::White {
                    "white"
                } else {
                    "black"
                }
                .into(),
            });
        }
        self.state.remaining = 0;
    }
    pub fn view(&self) -> GameView {
        let s = &self.state;
        let can_move =
            s.outcome.is_none() && (self.mode == GameMode::Classic || s.active.is_some());
        GameView {
            mode: self.mode,
            classic_stats: (self.mode == GameMode::Classic).then(|| {
                crate::classic_stats::calculate(
                    self.past
                        .iter()
                        .chain(std::iter::once(s))
                        .map(|state| (&state.position, state.event.as_ref())),
                )
            }),
            history: self
                .past
                .iter()
                .chain(std::iter::once(&self.state))
                .chain(self.future.iter().rev())
                .enumerate()
                .filter_map(|(index, state)| {
                    state
                        .event
                        .clone()
                        .map(|action| HistoryEntry { index, action })
                })
                .collect(),
            history_index: self.past.len(),
            history_length: self.past.len() + self.future.len(),
            tactical_moves: Vec::new(),
            capture_moves: if can_move {
                s.position
                    .legal_moves()
                    .iter()
                    .filter(|m| m.is_capture())
                    .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
                    .collect()
            } else {
                Vec::new()
            },
            fen: Fen::from_position(&s.position, EnPassantMode::Legal).to_string(),
            legal_moves: if can_move {
                s.position
                    .legal_moves()
                    .iter()
                    .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
                    .collect()
            } else {
                Vec::new()
            },
            can_undo: !self.past.is_empty(),
            can_redo: !self.future.is_empty(),
            active_card: s.active,
            moves_remaining: s.remaining,
            deck_remaining: s.deck.draw.len(),
            discard_count: s.deck.discard.len(),
            last_discard: s.deck.discard.last().copied(),
            shuffle_count: s.deck.shuffles,
            can_draw: self.mode == GameMode::Cards && s.active.is_none() && s.outcome.is_none(),
            in_check: s.position.is_check(),
            restore_options: self.restore_options(),
            outcome: s.outcome.clone(),
            danger_moves: if can_move {
                s.position
                    .legal_moves()
                    .iter()
                    .filter_map(|m| {
                        let uci = UciMove::from_move(*m, CastlingMode::Standard).to_string();
                        let target = uci[2..4].parse::<Square>().unwrap();
                        let mut next = s.position.clone();
                        next.play_unchecked(*m);
                        let board = next.board();
                        let attacked = board
                            .attacks_to(target, next.turn(), board.occupied())
                            .any();
                        let en_passant = next.legal_moves().iter().any(|reply| {
                            reply.is_en_passant()
                                && Square::from_coords(
                                    reply.to().file(),
                                    reply.from().unwrap().rank(),
                                ) == target
                        });
                        (attacked || en_passant).then_some(uci)
                    })
                    .collect()
            } else {
                Vec::new()
            },
            checked_king: if s.position.is_check() {
                s.position
                    .board()
                    .king_of(s.position.turn())
                    .map(|sq| sq.to_string())
            } else {
                None
            },
            // Return the inventory in a fixed order, never the secret draw order.
            remaining_cards: {
                let mut cards = s.deck.draw.clone();
                cards.sort_by_key(|c| (c.suit as u8, c.rank as u8));
                cards
            },
            discarded_cards: s.discarded.clone(),
            captured_pieces: s
                .captured
                .iter()
                .map(|piece| {
                    format!(
                        "{}{}",
                        if piece.color == Color::White {
                            "w"
                        } else {
                            "b"
                        },
                        piece.role.upper_char()
                    )
                })
                .collect(),
        }
    }
    pub fn training_view(&self) -> GameView {
        let mut view = self.view();
        if self.mode == GameMode::Classic
            && self.state.position.turn() == Color::Black
            && self.state.outcome.is_none()
        {
            view.tactical_moves = crate::classic::tactical_moves(&self.state.position);
        }
        view
    }

    pub fn draw_card(&mut self) -> Result<(), String> {
        if self.mode != GameMode::Cards {
            return Err("В классических шахматах карты не используются".into());
        }
        if self.state.active.is_some() || self.state.outcome.is_some() {
            return Err("Сначала завершите розыгрыш текущей карты".into());
        }
        self.checkpoint();
        if self.state.deck.draw.is_empty() {
            self.state.discarded.clear();
        }
        let card = self
            .state
            .deck
            .take()
            .expect("the 28 cards are in draw or discard");
        self.state.remaining = card.rank.moves();
        self.state.active = Some(card);
        self.state.active_owner = Some(self.state.position.turn());
        self.state.event = Some(HistoryAction {
            player: player_name(self.state.position.turn()).into(),
            card: Some(card),
            kind: "draw".into(),
            label: "Вытянута карта".into(),
            from: None,
            to: None,
            forfeited_moves: 0,
        });
        // A face card may still save a checked king by restoring a blocking piece.
        if self.state.position.legal_moves().is_empty() && self.restore_options().is_empty() {
            self.state.outcome = Some(
                if self.state.position.is_check() {
                    if self.state.position.turn() == Color::White {
                        "Мат. Победили чёрные."
                    } else {
                        "Мат. Победили белые."
                    }
                } else {
                    "Пат. Ничья."
                }
                .into(),
            );
            self.finish_card();
        }
        Ok(())
    }
    /// Returns the number of forfeited moves when confirmation is required.
    /// The position and history remain unchanged until the move is confirmed.
    pub fn play(&mut self, uci: &str, confirm_check: bool) -> Result<Option<u8>, String> {
        if self.state.outcome.is_some() {
            return Err("Партия завершена".into());
        }
        if self.mode == GameMode::Cards && self.state.active.is_none() {
            return Err("В начале хода вытяните карту".into());
        }
        let uci: UciMove = uci.parse().map_err(|_| "Некорректный UCI".to_string())?;
        let m = uci
            .to_move(&self.state.position)
            .map_err(|_| "Нелегальный ход".to_string())?;
        let mut next = self.state.position.clone();
        next.play_unchecked(m);
        let checking = next.is_check();
        if checking && self.state.remaining > 1 && !confirm_check {
            return Ok(Some(self.state.remaining - 1));
        }
        let remaining = self.state.remaining.saturating_sub(1);
        let uci_text = uci.to_string();
        let event = HistoryAction {
            player: player_name(self.state.position.turn()).into(),
            card: self.state.active,
            kind: "move".into(),
            label: format!(
                "{} {} {} {}{}{}",
                if m.is_castle() {
                    "Рокировка"
                } else {
                    role_name(m.role())
                },
                &uci_text[..2],
                if m.is_capture() { "×" } else { "→" },
                &uci_text[2..4],
                m.promotion()
                    .map(|role| format!(" = {}", role_name(role)))
                    .unwrap_or_default(),
                if checking { " · Шах" } else { "" }
            ),
            from: Some(uci_text[..2].into()),
            to: Some(uci_text[2..4].into()),
            forfeited_moves: if checking { remaining } else { 0 },
        };
        let mut keep_turn = false;
        if remaining > 0 && !checking {
            let mut setup = next.to_setup(EnPassantMode::Always);
            setup.swap_turn();
            let continued = from_setup(setup)?;
            if !continued.legal_moves().is_empty() {
                next = continued;
                keep_turn = true;
            }
        }
        self.checkpoint();
        self.state.event = Some(event);
        if let Some(role) = m.capture() {
            self.state.captured.push(Piece {
                color: self.state.position.turn().other(),
                role,
            });
        }
        self.state.position = next;
        self.state.remaining = remaining;
        if self.mode == GameMode::Classic {
            self.state.outcome = crate::classic::outcome(
                &self.state.position,
                self.past.iter().map(|state| &state.position),
            );
        } else if !keep_turn {
            self.finish_card();
        }
        Ok(None)
    }
    fn restored_position(&self, role: Role, square: Square) -> Result<Chess, String> {
        let s = &self.state;
        let card = s.active.ok_or("Сначала вытяните карту")?;
        if s.outcome.is_some()
            || !card.rank.can_restore()
            || (role == Role::Queen && card.rank != Rank::K)
            || role == Role::King
        {
            return Err("Эта карта не позволяет восстановить выбранную фигуру".into());
        }
        let piece = Piece {
            role,
            color: s.position.turn(),
        };
        if !s.captured.contains(&piece) {
            return Err("Такой потерянной фигуры нет".into());
        }
        if Board::new().piece_at(square) != Some(piece)
            || s.position.board().piece_at(square).is_some()
        {
            return Err("Выберите свободную исходную клетку этой фигуры".into());
        }
        let mut setup = s.position.to_setup(EnPassantMode::Always);
        setup.board.set_piece_at(square, piece);
        setup.halfmoves = 0;
        // Restoring consumes the card. Castling rights are never restored.
        setup.swap_turn();
        if s.position.turn() == Color::Black {
            setup.fullmoves = setup.fullmoves.saturating_add(1);
        }
        from_setup(setup)
    }
    fn restore_options(&self) -> Vec<RestoreOption> {
        if self.state.outcome.is_some() {
            return Vec::new();
        }
        Board::new()
            .iter()
            .filter_map(|(square, piece)| {
                self.restored_position(piece.role, square)
                    .ok()
                    .map(|_| RestoreOption {
                        role: piece.role.char().to_string(),
                        square: square.to_string(),
                        piece: format!(
                            "{}{}",
                            if piece.color == Color::White {
                                "w"
                            } else {
                                "b"
                            },
                            piece.role.upper_char()
                        ),
                    })
            })
            .collect()
    }
    pub fn restore(&mut self, role: &str, square: &str) -> Result<(), String> {
        if self.mode != GameMode::Cards {
            return Err("В классических шахматах восстановление фигур недоступно".into());
        }
        let role = match role {
            "p" => Role::Pawn,
            "n" => Role::Knight,
            "b" => Role::Bishop,
            "r" => Role::Rook,
            "q" => Role::Queen,
            _ => return Err("Неизвестная фигура".into()),
        };
        let square = square
            .parse::<Square>()
            .map_err(|_| "Неизвестная клетка".to_string())?;
        let next = self.restored_position(role, square)?;
        self.checkpoint();
        self.state.event = Some(HistoryAction {
            player: player_name(self.state.position.turn()).into(),
            card: self.state.active,
            kind: "restore".into(),
            label: format!("Восстановление: {} → {}", role_name(role), square),
            from: None,
            to: Some(square.to_string()),
            forfeited_moves: 0,
        });
        let piece = Piece {
            role,
            color: self.state.position.turn(),
        };
        let index = self
            .state
            .captured
            .iter()
            .position(|p| *p == piece)
            .unwrap();
        self.state.captured.remove(index);
        self.state.position = next;
        self.finish_card();
        Ok(())
    }
    pub fn undo(&mut self) {
        if let Some(state) = self.past.pop() {
            self.future.push(std::mem::replace(&mut self.state, state));
        }
    }
    pub fn redo(&mut self) {
        if let Some(state) = self.future.pop() {
            self.past.push(std::mem::replace(&mut self.state, state));
        }
    }
    pub fn takeback_target(&self, requester: &str) -> Option<usize> {
        let is_move = |state: &State| {
            state.event.as_ref().is_some_and(|action| {
                matches!(action.kind.as_str(), "move" | "restore")
                    && (self.mode != GameMode::Classic || action.player == requester)
            })
        };
        if is_move(&self.state) {
            self.past.len().checked_sub(1)
        } else {
            self.past.iter().rposition(is_move)?.checked_sub(1)
        }
    }

    pub fn takeback_last_move(&mut self, requester: &str) -> Result<(), String> {
        let target = self
            .takeback_target(requester)
            .ok_or("Пока нет хода для возврата")?;
        self.seek(target)?;
        self.future.clear();
        Ok(())
    }

    pub fn seek(&mut self, index: usize) -> Result<(), String> {
        if index > self.past.len() + self.future.len() {
            return Err("Такого шага в истории нет".into());
        }
        while self.past.len() > index {
            self.undo();
        }
        while self.past.len() < index {
            self.redo();
        }
        Ok(())
    }
}

fn player_name(color: Color) -> &'static str {
    if color == Color::White {
        "white"
    } else {
        "black"
    }
}

fn role_name(role: Role) -> &'static str {
    match role {
        Role::Pawn => "Пешка",
        Role::Knight => "Конь",
        Role::Bishop => "Слон",
        Role::Rook => "Ладья",
        Role::Queen => "Ферзь",
        Role::King => "Король",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn force_card(game: &mut Game, rank: Rank) {
        let cards = &mut game.state.deck.draw;
        let index = cards.iter().position(|c| c.rank == rank).unwrap();
        let last = cards.len() - 1;
        cards.swap(index, last);
    }
    fn custom(fen: &str, rank: Rank) -> Game {
        let mut game = Game::default();
        game.state.position = fen
            .parse::<Fen>()
            .unwrap()
            .into_position(CastlingMode::Standard)
            .unwrap();
        force_card(&mut game, rank);
        game.draw_card().unwrap();
        game
    }
    #[test]
    fn card_required_and_four_moves_then_opponent() {
        let mut game = Game::default();
        assert!(game.play("e2e4", false).is_err());
        assert!(game.view().legal_moves.is_empty());
        force_card(&mut game, Rank::Four);
        game.draw_card().unwrap();
        assert!(game.draw_card().is_err());
        for (index, uci) in ["e2e3", "e3e4", "g1f3", "b1c3"].iter().enumerate() {
            assert_eq!(game.state.position.turn(), Color::White);
            assert!(game.play(uci, false).unwrap().is_none());
            assert_eq!(game.state.remaining, 3 - index as u8);
        }
        assert_eq!(game.state.position.turn(), Color::Black);
        assert!(game.view().can_draw);
        assert_eq!(game.state.deck.discard.len(), 1);
        assert_eq!(game.state.deck.draw.len(), 27);
        force_card(&mut game, Rank::A);
        game.draw_card().unwrap();
        game.play("e7e5", false).unwrap();
        assert_eq!(game.state.position.turn(), Color::White);
        assert_eq!(game.state.deck.discard.len(), 2);
    }
    #[test]
    fn checking_move_requires_confirmation_without_mutation_and_burns_remainder() {
        let mut game = custom("4k3/8/8/8/8/8/8/4K2R w - - 0 1", Rank::Four);
        game.play("h1h2", false).unwrap();
        let before = game.view().fen;
        let history = game.past.len();
        assert_eq!(game.play("h2h8", false).unwrap(), Some(2));
        assert_eq!(game.view().fen, before);
        assert_eq!(game.past.len(), history);
        assert_eq!(game.state.remaining, 3);
        assert!(game.state.active.is_some());
        assert!(game.play("h2h8", true).unwrap().is_none());
        assert!(game.view().in_check);
        assert_eq!(game.state.position.turn(), Color::Black);
        assert_eq!(game.state.remaining, 0);
        assert!(game.state.active.is_none());
        assert_eq!(game.state.deck.discard.len(), 1);
        game.undo();
        assert_eq!(game.view().fen, before);
        assert_eq!(game.state.remaining, 3);
        game.redo();
        assert!(game.state.active.is_none());
    }
    #[test]
    fn restoration_uses_lost_pieces_and_their_free_starting_squares() {
        for rank in [Rank::J, Rank::Q, Rank::K] {
            let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", rank);
            assert!(game.restore("n", "b1").is_err());
            game.state.captured = vec![
                Piece {
                    color: Color::White,
                    role: Role::Knight,
                },
                Piece {
                    color: Color::White,
                    role: Role::Queen,
                },
            ];
            assert!(game.restore("n", "c3").is_err());
            assert!(game.restore("k", "e1").is_err());
            let options = game.restore_options();
            assert!(options.iter().any(|o| o.role == "n" && o.square == "b1"));
            assert!(options.iter().any(|o| o.role == "n" && o.square == "g1"));
            if rank != Rank::K {
                assert!(game.restore("q", "d1").is_err());
            } else {
                assert!(options.iter().any(|o| o.role == "q" && o.square == "d1"));
            }
            game.restore("n", "g1").unwrap();
            assert_eq!(
                game.state.position.board().piece_at(Square::G1),
                Some(Piece {
                    color: Color::White,
                    role: Role::Knight
                })
            );
            assert_eq!(game.state.captured.len(), 1);
            assert_eq!(game.view().captured_pieces, vec!["wQ"]);
            assert!(game.state.active.is_none());
            assert_eq!(game.state.position.turn(), Color::Black);
            game.undo();
            assert_eq!(game.state.captured.len(), 2);
            assert_eq!(game.view().captured_pieces, vec!["wN", "wQ"]);
            assert_eq!(game.state.active.unwrap().rank, rank);
            game.redo();
            assert_eq!(game.state.captured.len(), 1);
        }
        let mut game = custom("4k3/8/8/8/8/8/8/1N2K3 w - - 0 1", Rank::K);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Knight,
        });
        assert!(game.restore("n", "b1").is_err());
        assert!(game.restore("n", "g1").is_ok());
    }
    #[test]
    fn restoration_must_block_check_and_can_itself_give_check() {
        let mut game = custom("6k1/8/8/8/8/8/8/r3K3 w - - 0 1", Rank::J);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Knight,
        });
        assert!(game.view().in_check);
        assert!(game.restore("n", "g1").is_err());
        game.restore("n", "b1").unwrap();
        assert_eq!(game.state.position.turn(), Color::Black);
        assert!(!game.state.position.is_check());

        let mut game = custom("k7/8/8/8/8/8/8/4K3 w - - 0 1", Rank::K);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Rook,
        });
        game.restore("r", "a1").unwrap();
        assert!(game.state.position.is_check());
        assert!(!game.state.position.castles().has_color(Color::White));
    }
    #[test]
    fn capture_en_passant_and_promotion_can_be_undone() {
        for (fen, uci, captured_role) in [
            ("4k3/8/8/8/8/8/r7/R3K3 w - - 0 1", "a1a2", Some(Role::Rook)),
            (
                "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
                "e5d6",
                Some(Role::Pawn),
            ),
            ("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8q", None),
            ("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1g1", None),
        ] {
            let mut game = custom(fen, Rank::A);
            let before = game.view().fen;
            if captured_role.is_some() {
                assert!(game.view().capture_moves.contains(&uci.to_string()));
            }
            game.play(uci, true).unwrap();
            if let Some(role) = captured_role {
                assert_eq!(
                    game.view().captured_pieces,
                    vec![format!("b{}", role.upper_char())]
                );
                assert_eq!(
                    game.state.captured,
                    vec![Piece {
                        color: Color::Black,
                        role
                    }]
                );
            }
            let after = game.view().fen;
            game.undo();
            assert_eq!(game.view().fen, before);
            assert!(game.state.captured.is_empty());
            assert!(game.view().captured_pieces.is_empty());
            game.redo();
            assert_eq!(game.view().fen, after);
        }
    }
    #[test]
    fn undo_redo_restore_deck_and_repeated_shuffle_cannot_reroll() {
        let mut game = Game::default();
        game.state.deck.discard = std::mem::take(&mut game.state.deck.draw);
        game.draw_card().unwrap();
        let card = game.state.active;
        let order = game.state.deck.draw.clone();
        assert_eq!(game.state.deck.shuffles, 1);
        game.undo();
        assert_eq!(game.state.deck.shuffles, 0);
        assert_eq!(game.state.deck.discard.len(), 28);
        game.redo();
        assert_eq!(game.state.active, card);
        assert_eq!(game.state.deck.draw, order);
        game.undo();
        game.draw_card().unwrap();
        assert_eq!(game.state.active, card);
        assert_eq!(game.state.deck.draw, order);
        assert!(game.future.is_empty());
    }
    #[test]
    fn a_face_card_can_save_an_otherwise_mated_king() {
        for rank in [Rank::J, Rank::Three] {
            let mut game = Game::default();
            game.state.position = "rr4k1/8/8/8/8/8/8/K7 w - - 0 1"
                .parse::<Fen>()
                .unwrap()
                .into_position(CastlingMode::Standard)
                .unwrap();
            assert!(game.state.position.is_checkmate());
            game.state.captured.push(Piece {
                color: Color::White,
                role: Role::Pawn,
            });
            force_card(&mut game, rank);
            game.draw_card().unwrap();
            if rank == Rank::J {
                assert!(game.view().outcome.is_none());
                assert!(game.view().legal_moves.is_empty());
                assert!(game.view().restore_options.iter().any(|o| o.square == "a2"));
                game.restore("p", "a2").unwrap();
            } else {
                assert!(game.view().outcome.is_some());
                assert!(!game.view().can_draw);
                assert!(game.draw_card().is_err());
            }
        }
    }
    #[test]
    fn black_restores_only_its_own_starting_squares() {
        let mut game = custom("4k3/8/8/8/8/8/8/4K3 b - - 0 1", Rank::J);
        game.state.captured.push(Piece {
            color: Color::Black,
            role: Role::Knight,
        });
        assert!(game.restore("n", "b1").is_err());
        game.restore("n", "b8").unwrap();
        assert_eq!(game.state.position.turn(), Color::White);
        assert_eq!(
            game.state.position.board().piece_at(Square::B8),
            Some(Piece {
                color: Color::Black,
                role: Role::Knight
            })
        );
    }
    #[test]
    fn danger_markers_use_the_resulting_board_and_include_en_passant() {
        let game = custom("r5k1/8/8/8/8/8/q7/R3K3 w - - 0 1", Rank::A);
        assert!(game.view().danger_moves.contains(&"a1a2".into()));
        assert!(!game.view().danger_moves.contains(&"a1c1".into()));
        let game = custom("6k1/8/8/8/3p4/8/4P3/4K3 w - - 0 1", Rank::A);
        assert!(game.view().danger_moves.contains(&"e2e4".into()));
        let game = custom("6k1/8/8/8/8/8/8/r3K3 w - - 0 1", Rank::J);
        assert_eq!(game.view().checked_king.as_deref(), Some("e1"));
    }
    #[test]
    fn discard_owners_and_card_inventory_follow_history_and_reshuffle() {
        let mut game = Game::default();
        for (uci, owner) in [("e2e4", "white"), ("e7e5", "black")] {
            force_card(&mut game, Rank::A);
            game.draw_card().unwrap();
            assert_eq!(
                game.view().remaining_cards.len() + game.state.deck.discard.len() + 1,
                28
            );
            game.play(uci, false).unwrap();
            assert_eq!(game.view().discarded_cards.last().unwrap().player, owner);
        }
        game.undo();
        assert_eq!(game.view().discarded_cards.len(), 1);
        game.redo();
        assert_eq!(game.view().discarded_cards.len(), 2);
        let cards = std::mem::take(&mut game.state.deck.draw);
        game.state.deck.discard.extend(cards);
        game.draw_card().unwrap();
        assert!(game.view().discarded_cards.is_empty());
        assert_eq!(game.view().remaining_cards.len(), 27);
        game.undo();
        assert_eq!(game.view().discarded_cards.len(), 2);
    }
    #[test]
    fn timeline_keeps_future_events_when_seeking_and_replaces_them_when_branching() {
        let mut game = Game::default();
        force_card(&mut game, Rank::A);
        game.draw_card().unwrap();
        let first_card = game.state.active;
        game.play("e2e4", false).unwrap();
        force_card(&mut game, Rank::A);
        game.draw_card().unwrap();
        game.play("e7e5", false).unwrap();
        let final_fen = game.view().fen;
        let view = game.view();
        assert_eq!(view.history_index, 4);
        assert_eq!(view.history_length, 4);
        assert_eq!(
            view.history.iter().map(|e| e.index).collect::<Vec<_>>(),
            vec![1, 2, 3, 4]
        );
        assert_eq!(view.history[0].action.player, "white");
        assert_eq!(view.history[2].action.player, "black");
        assert_eq!(view.history[1].action.from.as_deref(), Some("e2"));
        assert_eq!(view.history[1].action.to.as_deref(), Some("e4"));
        game.seek(1).unwrap();
        assert_eq!(game.view().history.len(), 4);
        assert_eq!(game.view().history_index, 1);
        assert_eq!(game.state.active, first_card);
        assert!(game.view().legal_moves.contains(&"e2e4".into()));
        game.seek(0).unwrap();
        assert_eq!(game.view().deck_remaining, 28);
        assert!(game.view().can_draw);
        game.seek(4).unwrap();
        assert_eq!(game.view().fen, final_fen);
        assert_eq!(game.view().discard_count, 2);
        assert!(game.seek(usize::MAX).is_err());
        assert_eq!(game.view().history_index, 4);
        game.seek(2).unwrap();
        game.draw_card().unwrap();
        game.play("c7c5", false).unwrap();
        let view = game.view();
        assert_eq!(view.history_length, 4);
        assert!(
            view.history
                .iter()
                .all(|e| e.action.from.as_deref() != Some("e7"))
        );
        assert_eq!(
            view.history.last().unwrap().action.to.as_deref(),
            Some("c5")
        );
    }
    #[test]
    fn timeline_restoration_and_check_confirmation_describe_only_committed_actions() {
        let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", Rank::J);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Knight,
        });
        game.restore("n", "g1").unwrap();
        let view = game.view();
        assert_eq!(view.history[1].action.kind, "restore");
        assert_eq!(view.history[1].action.card.unwrap().rank, Rank::J);
        assert_eq!(view.history[1].action.to.as_deref(), Some("g1"));
        game.seek(1).unwrap();
        assert_eq!(game.view().captured_pieces, vec!["wN"]);
        game.seek(2).unwrap();
        assert!(game.view().captured_pieces.is_empty());

        let mut game = custom("4k3/8/8/8/8/8/8/4K2R w - - 0 1", Rank::Four);
        assert_eq!(game.play("h1h8", false).unwrap(), Some(3));
        assert_eq!(game.view().history.len(), 1);
        game.play("h1h8", true).unwrap();
        assert_eq!(game.view().history.len(), 2);
        assert_eq!(game.view().history[1].action.forfeited_moves, 3);
        assert!(game.view().history[1].action.label.contains("Шах"));
    }
    #[test]
    fn persisted_game_keeps_captures_history_and_rng_state() {
        let mut game = Game::default();
        for (rank, uci) in [(Rank::A, "e2e4"), (Rank::A, "d7d5"), (Rank::J, "e4d5")] {
            force_card(&mut game, rank);
            game.draw_card().unwrap();
            game.play(uci, true).unwrap();
        }
        game.seek(2).unwrap();
        let saved = serde_json::to_string(&game).unwrap();
        let mut loaded: Game = serde_json::from_str(&saved).unwrap();
        assert_eq!(
            serde_json::to_value(game.view()).unwrap(),
            serde_json::to_value(loaded.view()).unwrap()
        );
        game.seek(6).unwrap();
        loaded.seek(6).unwrap();
        assert_eq!(loaded.view().captured_pieces, vec!["bP"]);
        game.draw_card().unwrap();
        loaded.draw_card().unwrap();
        assert_eq!(game.state.active, loaded.state.active);
        assert_eq!(game.state.deck.draw, loaded.state.deck.draw);
        let mut deck = game.state.deck.clone();
        deck.discard.extend(std::mem::take(&mut deck.draw));
        let mut restored: crate::cards::Deck =
            serde_json::from_str(&serde_json::to_string(&deck).unwrap()).unwrap();
        assert_eq!(deck.take(), restored.take());
        assert_eq!(deck.draw, restored.draw);
    }
    #[test]
    fn persisted_position_preserves_en_passant() {
        let game = custom("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", Rank::A);
        let mut loaded: Game =
            serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        assert!(loaded.view().capture_moves.contains(&"e5d6".into()));
        loaded.play("e5d6", true).unwrap();
        assert_eq!(loaded.view().captured_pieces, vec!["bP"]);
    }
    #[test]
    fn queen_restoration_and_card_restrictions() {
        let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", Rank::K);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Queen,
        });
        game.restore("q", "d1").unwrap();
        assert_eq!(
            game.state
                .position
                .board()
                .piece_at(Square::D1)
                .unwrap()
                .role,
            Role::Queen
        );
        let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", Rank::A);
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Knight,
        });
        assert!(game.restore("n", "b1").is_err());
    }
}

#[cfg(test)]
mod classic_tests {
    use super::*;

    #[test]
    fn resignation_finishes_both_modes_and_preserves_history() {
        let mut game = Game::new(GameMode::Classic);
        let initial = game.view().fen;
        game.resign("black").unwrap();
        let view = game.view();
        assert_eq!(view.fen, initial);
        assert_eq!(
            view.outcome.as_deref(),
            Some("Чёрные сдались. Победили белые.")
        );
        assert!(view.legal_moves.is_empty());
        assert_eq!(view.history[0].action.kind, "resign");
        assert_eq!(view.history[0].action.player, "black");
        assert!(game.resign("white").is_err());
        assert!(game.play("e2e4", false).is_err());
        let saved = serde_json::to_string(&game).unwrap();
        let mut restored: Game = serde_json::from_str(&saved).unwrap();
        assert_eq!(restored.view().outcome, view.outcome);
        restored.undo();
        assert!(restored.view().outcome.is_none());
        restored.redo();
        assert_eq!(restored.view().outcome, view.outcome);

        let mut card_game = Game::new(GameMode::Cards);
        card_game.draw_card().unwrap();
        assert!(card_game.view().active_card.is_some());
        card_game.resign_current().unwrap();
        let view = card_game.view();
        assert_eq!(
            view.outcome.as_deref(),
            Some("Белые сдались. Победили чёрные.")
        );
        assert!(view.active_card.is_none());
        assert_eq!(view.discard_count, 1);
        assert!(!view.can_draw);
        card_game.undo();
        assert!(card_game.view().active_card.is_some());
        assert!(card_game.view().outcome.is_none());
    }

    #[test]
    fn black_tactics_are_only_added_to_training_view() {
        let mut game = Game::new(GameMode::Classic);
        for uci in ["f2f3", "e7e5", "g2g4"] {
            game.play(uci, false).unwrap();
        }
        assert!(game.view().tactical_moves.is_empty());
        assert!(
            game.training_view()
                .tactical_moves
                .iter()
                .any(|mv| mv.uci == "d8h4")
        );
        game.play("d8h4", false).unwrap();
        assert!(game.training_view().tactical_moves.is_empty());
    }

    #[test]
    fn classic_turns_history_and_reset_are_independent_of_cards() {
        let mut game = Game::new(GameMode::Classic);
        let initial = game.view();
        assert_eq!(initial.legal_moves.len(), 20);
        assert_eq!(initial.deck_remaining, 0);
        assert!(!initial.can_draw);
        assert!(game.draw_card().is_err());
        assert!(game.restore("p", "e2").is_err());
        game.play("e2e4", false).unwrap();
        assert!(game.play("d2d4", false).is_err());
        game.play("d7d5", false).unwrap();
        game.play("e4d5", false).unwrap();
        assert_eq!(game.view().captured_pieces, vec!["bP"]);
        assert_eq!(game.view().history_length, 3);
        assert!(
            game.view()
                .history
                .iter()
                .all(|entry| entry.action.card.is_none())
        );
        let saved = serde_json::to_string(&game).unwrap();
        let mut loaded: Game = serde_json::from_str(&saved).unwrap();
        assert_eq!(loaded.view().mode, GameMode::Classic);
        assert_eq!(loaded.view().fen, game.view().fen);
        loaded.seek(1).unwrap();
        assert!(loaded.view().captured_pieces.is_empty());
        loaded.seek(3).unwrap();
        loaded.takeback_last_move("white").unwrap();
        assert_eq!(loaded.view().history_length, 2);
        assert!(loaded.view().captured_pieces.is_empty());
        loaded.reset();
        assert_eq!(loaded.view().mode, GameMode::Classic);
        assert_eq!(loaded.view().fen, initial.fen);
        assert_eq!(loaded.view().legal_moves.len(), 20);
    }

    #[test]
    fn classic_takeback_rewinds_the_requesters_move_and_any_reply() {
        let mut game = Game::new(GameMode::Classic);
        assert_eq!(game.takeback_target("white"), None);
        game.play("e2e4", false).unwrap();
        assert_eq!(game.takeback_target("black"), None);
        assert!(game.takeback_last_move("black").is_err());
        game.play("d7d5", false).unwrap();
        game.play("e4d5", false).unwrap();
        assert_eq!(game.takeback_target("white"), Some(2));
        assert_eq!(game.takeback_target("black"), Some(1));
        game.takeback_last_move("black").unwrap();
        let view = game.view();
        assert_eq!(view.history_length, 1);
        assert!(view.legal_moves.contains(&"e7e5".into()));
        assert!(view.captured_pieces.is_empty());
        assert!(!view.can_redo);
        game.takeback_last_move("white").unwrap();
        assert_eq!(game.view().history_length, 0);
    }

    #[test]
    fn classic_stats_follow_individual_pieces_and_rollback() {
        let mut game = Game::new(GameMode::Classic);
        for uci in ["e2e4", "d7d5", "e4d5", "c7c6", "d5c6"] {
            game.play(uci, false).unwrap();
        }
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.pieces.len(), 32);
        let pawn = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "e2")
            .unwrap();
        assert_eq!((pawn.kills, pawn.deaths, pawn.pawn_distance), (2, 0, 4));
        assert_eq!(pawn.square.as_deref(), Some("c6"));
        assert_eq!(stats.material.last().unwrap().balance, 2);
        assert_eq!(stats.last_capture.unwrap().kills, 2);
        game.play("b7c6", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "e2")
            .unwrap();
        assert_eq!((pawn.kills, pawn.deaths), (2, 1));
        assert!(pawn.square.is_none());
        assert_eq!(stats.material.last().unwrap().balance, 1);
        let saved = serde_json::to_string(&game).unwrap();
        let mut restored: Game = serde_json::from_str(&saved).unwrap();
        assert_eq!(
            serde_json::to_value(restored.view()).unwrap(),
            serde_json::to_value(game.view()).unwrap()
        );
        restored.takeback_last_move("white").unwrap();
        let stats = restored.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "e2")
            .unwrap();
        assert_eq!((pawn.kills, pawn.deaths, pawn.pawn_distance), (1, 0, 3));
        assert_eq!(pawn.square.as_deref(), Some("d5"));
        assert!(stats.last_capture.is_none());
        assert_eq!(stats.material.last().unwrap().index, 4);
        restored.reset();
        assert_eq!(restored.view().classic_stats.unwrap().material.len(), 1);
    }

    #[test]
    fn classic_stats_track_five_captures_by_one_piece() {
        let mut game = Game::new(GameMode::Classic);
        for uci in [
            "e2e4", "d7d5", "e4d5", "c7c6", "d5c6", "g8f6", "c6b7", "g7g6", "b7a8q", "f8g7", "a8b8",
        ] {
            game.play(uci, false).unwrap();
        }
        let stats = game.view().classic_stats.unwrap();
        let promoted = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "e2")
            .unwrap();
        assert_eq!(
            (promoted.kills, promoted.captured_value, promoted.deaths),
            (5, 11, 0)
        );
        assert_eq!((promoted.piece.as_str(), promoted.pawn_distance), ("wQ", 6));
        let capture = stats.last_capture.unwrap();
        assert_eq!((capture.kills, capture.square.as_str()), (5, "b8"));
    }

    #[test]
    fn classic_stats_handle_castling_en_passant_promotion_and_mate() {
        fn custom(fen: &str) -> Game {
            let mut game = Game::new(GameMode::Classic);
            game.state.position = fen
                .parse::<Fen>()
                .unwrap()
                .into_position(CastlingMode::Standard)
                .unwrap();
            game
        }
        let mut game = custom("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
        game.play("e1g1", false).unwrap();
        game.play("e8c8", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        for (start, end) in [("e1", "g1"), ("h1", "f1"), ("e8", "c8"), ("a8", "d8")] {
            assert_eq!(
                stats
                    .pieces
                    .iter()
                    .find(|p| p.start_square == start)
                    .unwrap()
                    .square
                    .as_deref(),
                Some(end)
            );
        }
        let mut game = custom("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
        game.play("e5d6", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "e5")
            .unwrap();
        assert_eq!((pawn.kills, pawn.pawn_distance), (1, 1));
        assert_eq!(
            stats
                .pieces
                .iter()
                .find(|p| p.start_square == "d5")
                .unwrap()
                .deaths,
            1
        );
        let mut game = custom("1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1");
        game.play("a7b8q", false).unwrap();
        game.play("e8f7", false).unwrap();
        game.play("b8b6", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|p| p.start_square == "a7")
            .unwrap();
        assert_eq!(
            (
                pawn.initial_piece.as_str(),
                pawn.piece.as_str(),
                pawn.kills,
                pawn.pawn_distance
            ),
            ("wP", "wQ", 1, 1)
        );
        assert_eq!(pawn.square.as_deref(), Some("b6"));
        assert_eq!(stats.material.last().unwrap().balance, 9);
        let mut game = Game::new(GameMode::Classic);
        for uci in ["f2f3", "e7e5", "g2g4", "d8h4"] {
            game.play(uci, false).unwrap();
        }
        assert!(
            game.view()
                .classic_stats
                .unwrap()
                .pieces
                .iter()
                .find(|p| p.start_square == "d8")
                .unwrap()
                .checkmate
        );
    }

    #[test]
    fn classic_checkmate_and_repetition_end_immediately() {
        let mut game = Game::new(GameMode::Classic);
        for uci in ["f2f3", "e7e5", "g2g4", "d8h4"] {
            assert_eq!(game.play(uci, false).unwrap(), None);
        }
        assert_eq!(
            game.view().outcome.as_deref(),
            Some("Мат. Победили чёрные.")
        );
        assert!(game.view().legal_moves.is_empty());
        game.undo();
        assert!(game.view().outcome.is_none());
        game.redo();
        assert!(game.view().outcome.is_some());
        game.reset();
        for _ in 0..2 {
            for uci in ["g1f3", "g8f6", "f3g1", "f6g8"] {
                game.play(uci, false).unwrap();
            }
        }
        assert!(game.view().outcome.unwrap().contains("повторение"));
    }

    #[test]
    fn old_card_room_without_mode_loads_as_28card() {
        let game = Game::default();
        let mut value = serde_json::to_value(&game).unwrap();
        value.as_object_mut().unwrap().remove("mode");
        let mut loaded: Game = serde_json::from_value(value).unwrap();
        assert_eq!(loaded.view().mode, GameMode::Cards);
        assert!(loaded.view().can_draw);
        assert!(loaded.view().legal_moves.is_empty());
        loaded.draw_card().unwrap();
        assert!(loaded.view().history[0].action.card.is_some());
    }
}
