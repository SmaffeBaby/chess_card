use crate::{
    GameMode,
    cards::{Card, Deck, Rank, Suit},
};
use serde::{Deserialize, Serialize};
use shakmaty::{
    Board, CastlingMode, Chess, Color, EnPassantMode, File, FromSetup, Move, Piece, Position, Role,
    Square, fen::Fen, uci::UciMove,
};

#[derive(Clone, Serialize, Deserialize)]
struct State {
    #[serde(
        serialize_with = "serialize_position",
        deserialize_with = "deserialize_position"
    )]
    position: Chess,
    deck: Deck,
    #[serde(default)]
    black_deck: Option<Deck>,
    #[serde(default)]
    moved_squares: Vec<String>,
    #[serde(default)]
    handover_fen: Option<String>,
    #[serde(default)]
    hands: PlayerHands,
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
            deck: Deck::with_suits(&[Suit::Hearts, Suit::Diamonds]),
            black_deck: Some(Deck::with_suits(&[Suit::Clubs, Suit::Spades])),
            moved_squares: Vec::new(),
            handover_fen: None,
            hands: PlayerHands::default(),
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

impl State {
    fn deck_for(&self, color: Color) -> &Deck {
        if color == Color::Black {
            self.black_deck.as_ref().unwrap_or(&self.deck)
        } else {
            &self.deck
        }
    }

    fn deck_for_mut(&mut self, color: Color) -> &mut Deck {
        if color == Color::Black {
            self.black_deck.as_mut().unwrap_or(&mut self.deck)
        } else {
            &mut self.deck
        }
    }

    fn new_card_rules(&self) -> bool {
        self.black_deck.is_some()
    }

    fn can_redraw(&self, redraws_used: PlayerRedraws) -> bool {
        self.new_card_rules()
            && self.outcome.is_none()
            && self
                .active
                .is_some_and(|card| self.remaining == card.rank.moves())
            && !redraws_used.used(self.position.turn())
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
pub struct DeckView {
    pub deck_remaining: usize,
    pub discard_count: usize,
    pub last_discard: Option<Card>,
    pub shuffle_count: u32,
    pub remaining_cards: Vec<Card>,
}

impl DeckView {
    fn from_deck(deck: &Deck) -> Self {
        let mut remaining_cards = deck.draw.clone();
        remaining_cards.sort_by_key(|card| (card.suit as u8, card.rank as u8));
        Self {
            deck_remaining: deck.draw.len(),
            discard_count: deck.discard.len(),
            last_discard: deck.discard.last().copied(),
            shuffle_count: deck.shuffles,
            remaining_cards,
        }
    }
}

#[derive(Serialize)]
pub struct PlayerDecks {
    pub white: DeckView,
    pub black: DeckView,
}

#[derive(Clone, Default, Serialize, Deserialize)]
struct Hand {
    cards: Vec<Card>,
    exchanged: bool,
}

#[derive(Clone, Default, Serialize, Deserialize)]
struct PlayerHands {
    white: Hand,
    black: Hand,
}

impl PlayerHands {
    fn get(&self, color: Color) -> &Hand {
        if color == Color::White {
            &self.white
        } else {
            &self.black
        }
    }

    fn get_mut(&mut self, color: Color) -> &mut Hand {
        if color == Color::White {
            &mut self.white
        } else {
            &mut self.black
        }
    }
}

#[derive(Serialize)]
pub struct HandView {
    pub cards: Vec<Card>,
    pub count: usize,
    pub can_exchange: bool,
}

impl State {
    fn can_exchange(&self, color: Color) -> bool {
        let hand = self.hands.get(color);
        // Only the first full hand leaves seven replacement cards in the draw pile.
        hand.cards.len() == 7 && !hand.exchanged && self.deck_for(color).draw.len() == 7
    }

    fn hand_view(&self, color: Color) -> HandView {
        let hand = self.hands.get(color);
        HandView {
            cards: hand.cards.clone(),
            count: hand.cards.len(),
            can_exchange: self.can_exchange(color),
        }
    }
}

#[derive(Serialize)]
pub struct PlayerHandViews {
    pub white: HandView,
    pub black: HandView,
}

#[derive(Clone, Copy, Default, Serialize, Deserialize)]
pub struct PlayerRedraws {
    pub white: bool,
    pub black: bool,
}

impl PlayerRedraws {
    fn used(&self, color: Color) -> bool {
        if color == Color::White {
            self.white
        } else {
            self.black
        }
    }

    fn mark_used(&mut self, color: Color) {
        if color == Color::White {
            self.white = true;
        } else {
            self.black = true;
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SeriesEndReason {
    Check,
    Capture,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct SeriesConfirmation {
    pub forfeited_moves: u8,
    pub reason: SeriesEndReason,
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
    pub queen_restore_used: bool,
    pub outcome: Option<String>,
    pub danger_moves: Vec<String>,
    pub checked_king: Option<String>,
    pub remaining_cards: Vec<Card>,
    pub discarded_cards: Vec<DiscardedCard>,
    pub player_decks: Option<PlayerDecks>,
    pub player_hands: Option<PlayerHandViews>,
    pub can_end_series: bool,
    pub can_redraw: bool,
    pub redraws_used: Option<PlayerRedraws>,
    pub moved_squares: Vec<String>,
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

fn card_move_allowed(rank: Rank, moved: &[String], m: Move) -> bool {
    if rank == Rank::A || moved.is_empty() {
        return true;
    }
    let Some(from) = m.from() else {
        return false;
    };
    if moved.contains(&from.to_string()) {
        return false;
    }
    if let Move::Castle { rook, .. } = m {
        return !moved.contains(&rook.to_string());
    }
    true
}

fn moved_after(rank: Rank, moved: &[String], m: Move) -> Vec<String> {
    let uci = UciMove::from_move(m, CastlingMode::Standard).to_string();
    let destination = uci[2..4].to_string();
    // The ace allows either piece to move on the second action.
    if rank == Rank::A {
        return vec![destination];
    }
    let mut squares = moved.to_vec();
    squares.push(destination);
    if let Move::Castle { king, rook } = m {
        let file = if rook.file() > king.file() {
            File::F
        } else {
            File::D
        };
        squares.push(Square::from_coords(file, king.rank()).to_string());
    }
    squares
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
            game.state.black_deck = None;
        } else if mode == GameMode::SevenHands {
            game.refill_hand(Color::White);
            game.refill_hand(Color::Black);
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
            let owner = self
                .state
                .active_owner
                .take()
                .expect("active card has an owner");
            self.state.deck_for_mut(owner).discard.push(card);
            self.state.discarded.push(DiscardedCard {
                card,
                player: if owner == Color::White {
                    "white"
                } else {
                    "black"
                }
                .into(),
            });
            if self.mode == GameMode::SevenHands
                && self.state.outcome.is_none()
                && self.state.hands.get(owner).cards.is_empty()
            {
                self.refill_hand(owner);
            }
        }
        self.state.remaining = 0;
        self.state.moved_squares.clear();
        self.state.handover_fen = None;
    }
    // The action itself can trigger a shuffle, so charge it to the preceding deck.
    // Committed history also covers saved games and undo/redo.
    fn current_cycle_actions(&self) -> impl Iterator<Item = (Color, &HistoryAction)> {
        self.past
            .iter()
            .zip(self.past.iter().skip(1).chain(std::iter::once(&self.state)))
            .filter_map(|(before, after)| {
                let action = after.event.as_ref()?;
                let color = before.position.turn();
                (before.deck_for(color).shuffles == self.state.deck_for(color).shuffles)
                    .then_some((color, action))
            })
    }

    fn queen_restore_used(&self, player: Color) -> bool {
        // A queen can only be restored on her original square.
        let home = if player == Color::White { "d1" } else { "d8" };
        self.current_cycle_actions().any(|(color, action)| {
            color == player && action.kind == "restore" && action.to.as_deref() == Some(home)
        })
    }

    fn redraws_used(&self) -> PlayerRedraws {
        let mut used = PlayerRedraws::default();
        for (color, action) in self.current_cycle_actions() {
            if action.kind == "redraw" {
                used.mark_used(color);
            }
        }
        used
    }

    pub fn view(&self) -> GameView {
        let s = &self.state;
        let can_move =
            s.outcome.is_none() && (self.mode == GameMode::Classic || s.active.is_some());
        let moves: Vec<Move> = if can_move {
            s.position
                .legal_moves()
                .into_iter()
                .filter(|m| {
                    !s.new_card_rules()
                        || s.active
                            .is_none_or(|card| card_move_allowed(card.rank, &s.moved_squares, *m))
                })
                .collect()
        } else {
            Vec::new()
        };
        let black_deck = s.black_deck.as_ref();
        let redraws_used =
            (self.mode == GameMode::Cards && s.new_card_rules()).then(|| self.redraws_used());
        GameView {
            mode: self.mode,
            classic_stats: Some({
                let card_mate = self.mode != GameMode::Classic
                    && s.outcome.is_some()
                    && s.event
                        .as_ref()
                        .is_some_and(|action| matches!(action.kind.as_str(), "draw" | "redraw"))
                    && s.position.is_checkmate();
                crate::classic_stats::calculate(
                    self.past
                        .iter()
                        .chain(std::iter::once(s))
                        .map(|state| (&state.position, state.event.as_ref())),
                    self.mode,
                    card_mate,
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
            capture_moves: moves
                .iter()
                .filter(|m| m.is_capture())
                .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
                .collect(),
            fen: Fen::from_position(&s.position, EnPassantMode::Legal).to_string(),
            legal_moves: moves
                .iter()
                .map(|m| UciMove::from_move(*m, CastlingMode::Standard).to_string())
                .collect(),
            can_undo: !self.past.is_empty(),
            can_redo: !self.future.is_empty(),
            active_card: s.active,
            moves_remaining: s.remaining,
            deck_remaining: s.deck.draw.len() + black_deck.map_or(0, |deck| deck.draw.len()),
            discard_count: s.deck.discard.len() + black_deck.map_or(0, |deck| deck.discard.len()),
            last_discard: s.discarded.last().map(|entry| entry.card),
            shuffle_count: s.deck.shuffles + black_deck.map_or(0, |deck| deck.shuffles),
            player_decks: black_deck.map(|deck| PlayerDecks {
                white: DeckView::from_deck(&s.deck),
                black: DeckView::from_deck(deck),
            }),
            can_end_series: s.new_card_rules()
                && s.active.is_some()
                && s.handover_fen.is_some()
                && s.outcome.is_none(),
            player_hands: (self.mode == GameMode::SevenHands).then(|| PlayerHandViews {
                white: s.hand_view(Color::White),
                black: s.hand_view(Color::Black),
            }),
            can_redraw: redraws_used.is_some_and(|used| s.can_redraw(used)),
            redraws_used,
            moved_squares: s.moved_squares.clone(),
            can_draw: self.mode == GameMode::Cards && s.active.is_none() && s.outcome.is_none(),
            in_check: s.position.is_check(),
            restore_options: self.restore_options(),
            queen_restore_used: self.mode != GameMode::Classic
                && self.queen_restore_used(s.position.turn()),
            outcome: s.outcome.clone(),
            danger_moves: if can_move {
                moves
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
                if let Some(deck) = black_deck {
                    cards.extend(deck.draw.iter().copied());
                }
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
            return Err("В этом режиме вытягивание одной карты недоступно".into());
        }
        if self.state.active.is_some() || self.state.outcome.is_some() {
            return Err("Сначала завершите розыгрыш текущей карты".into());
        }
        self.checkpoint();
        let color = self.state.position.turn();
        let card = self.take_card(color);
        self.activate_card(color, card, "draw", "Вытянута карта");
        Ok(())
    }

    pub fn redraw_card(&mut self) -> Result<(), String> {
        if self.mode != GameMode::Cards || !self.state.can_redraw(self.redraws_used()) {
            return Err(
                "Замена доступна один раз за цикл колоды до первого действия по карте".into(),
            );
        }
        self.checkpoint();
        let color = self.state.position.turn();
        // Draw before discarding the active card so a reshuffle cannot return it.
        let replacement = self.take_card(color);
        self.finish_card();
        self.activate_card(color, replacement, "redraw", "Карта перевытянута");
        Ok(())
    }

    fn refill_hand(&mut self, color: Color) {
        let cards = (0..7).map(|_| self.take_card(color)).collect();
        *self.state.hands.get_mut(color) = Hand {
            cards,
            exchanged: false,
        };
    }

    fn hand_turn(&self) -> Result<Color, String> {
        if self.mode != GameMode::SevenHands
            || self.state.active.is_some()
            || self.state.outcome.is_some()
        {
            return Err("Выбор карт руки сейчас недоступен".into());
        }
        Ok(self.state.position.turn())
    }

    pub fn exchange_hand(&mut self, cards: &[Card]) -> Result<(), String> {
        let color = self.hand_turn()?;
        let hand = self.state.hands.get(color);
        if !self.state.can_exchange(color) {
            return Err(
                "Заменить карты можно только перед розыгрышем первой семёрки колоды".into(),
            );
        }
        if cards.is_empty()
            || cards.len() > 2
            || (cards.len() == 2 && cards[0] == cards[1])
            || cards.iter().any(|card| !hand.cards.contains(card))
        {
            return Err("Выберите одну или две разные карты из руки".into());
        }
        self.checkpoint();
        // Take all replacements before returning rejected cards to avoid drawing them again.
        for card in cards {
            let replacement = self.take_card(color);
            let hand = self.state.hands.get_mut(color);
            let index = hand
                .cards
                .iter()
                .position(|candidate| candidate == card)
                .unwrap();
            hand.cards[index] = replacement;
        }
        self.state
            .deck_for_mut(color)
            .return_cards(cards.iter().copied());
        self.state.hands.get_mut(color).exchanged = true;
        self.state.event = Some(HistoryAction {
            player: player_name(color).into(),
            card: None,
            kind: "exchange_hand".into(),
            label: format!(
                "{} · Замена карт: {}",
                if color == Color::White {
                    "Белые"
                } else {
                    "Чёрные"
                },
                cards.len()
            ),
            from: None,
            to: None,
            forfeited_moves: 0,
        });
        Ok(())
    }

    pub fn play_hand_card(&mut self, card: Card) -> Result<(), String> {
        let color = self.hand_turn()?;
        let index = self
            .state
            .hands
            .get(color)
            .cards
            .iter()
            .position(|candidate| *candidate == card)
            .ok_or("Этой карты нет в вашей руке")?;
        self.checkpoint();
        self.state.hands.get_mut(color).cards.remove(index);
        self.activate_card(color, card, "draw", "Выбрана карта из руки");
        Ok(())
    }

    pub fn room_view(&self, player: &str) -> GameView {
        let mut view = self.view();
        if let Some(hands) = &mut view.player_hands {
            let (opponent, opponent_deck) = if player == "white" {
                (
                    &mut hands.black,
                    &mut view.player_decks.as_mut().unwrap().black,
                )
            } else {
                (
                    &mut hands.white,
                    &mut view.player_decks.as_mut().unwrap().white,
                )
            };
            opponent.cards.clear();
            opponent.can_exchange = false;
            opponent_deck.remaining_cards.clear();
            view.remaining_cards.retain(|card| {
                matches!(card.suit, Suit::Hearts | Suit::Diamonds) == (player == "white")
            });
        }
        view
    }

    fn take_card(&mut self, color: Color) -> Card {
        if self.state.deck_for(color).draw.is_empty() {
            if self.state.new_card_rules() {
                self.state
                    .discarded
                    .retain(|entry| entry.player != player_name(color));
            } else {
                self.state.discarded.clear();
            }
        }
        self.state
            .deck_for_mut(color)
            .take()
            .expect("the player's cards are in draw or discard")
    }

    fn activate_card(&mut self, color: Color, card: Card, kind: &str, label: &str) {
        self.state.remaining = if card.rank == Rank::A && !self.state.new_card_rules() {
            1
        } else {
            card.rank.moves()
        };
        self.state.active = Some(card);
        self.state.active_owner = Some(color);
        self.state.event = Some(HistoryAction {
            player: player_name(self.state.position.turn()).into(),
            card: Some(card),
            kind: kind.into(),
            label: label.into(),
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
    }
    /// Returns the number of forfeited moves when confirmation is required.
    /// The position and history remain unchanged until the move is confirmed.
    pub fn play(
        &mut self,
        uci: &str,
        confirm_check: bool,
    ) -> Result<Option<SeriesConfirmation>, String> {
        if self.state.outcome.is_some() {
            return Err("Партия завершена".into());
        }
        if self.mode != GameMode::Classic && self.state.active.is_none() {
            return Err("В начале хода вытяните карту".into());
        }
        let uci: UciMove = uci.parse().map_err(|_| "Некорректный UCI".to_string())?;
        let m = uci
            .to_move(&self.state.position)
            .map_err(|_| "Нелегальный ход".to_string())?;
        let new_rules = self.state.new_card_rules();
        if new_rules
            && self
                .state
                .active
                .is_some_and(|card| !card_move_allowed(card.rank, &self.state.moved_squares, m))
        {
            return Err("Эта фигура уже ходила по текущей карте".into());
        }
        let mut next = self.state.position.clone();
        next.play_unchecked(m);
        let checking = next.is_check();
        let remaining = self.state.remaining.saturating_sub(1);
        let end_reason = if checking {
            Some(SeriesEndReason::Check)
        } else if new_rules && m.is_capture() {
            Some(SeriesEndReason::Capture)
        } else {
            None
        };
        if let Some(reason) = end_reason {
            if remaining > 0 && !confirm_check {
                return Ok(Some(SeriesConfirmation {
                    forfeited_moves: remaining,
                    reason,
                }));
            }
        }
        let moved = if new_rules {
            self.state
                .active
                .map(|card| moved_after(card.rank, &self.state.moved_squares, m))
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        let mut keep_turn = false;
        let mut handover_fen = None;
        if remaining > 0 && end_reason.is_none() {
            let mut setup = next.to_setup(EnPassantMode::Always);
            setup.swap_turn();
            let continued = from_setup(setup)?;
            if continued.legal_moves().iter().any(|candidate| {
                !new_rules
                    || self
                        .state
                        .active
                        .is_none_or(|card| card_move_allowed(card.rank, &moved, *candidate))
            }) {
                if new_rules {
                    handover_fen =
                        Some(Fen::from_position(&next, EnPassantMode::Always).to_string());
                }
                next = continued;
                keep_turn = true;
            }
        }
        let uci_text = UciMove::from_move(m, CastlingMode::Standard).to_string();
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
            forfeited_moves: if checking || (new_rules && !keep_turn) {
                remaining
            } else {
                0
            },
        };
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
        self.state.moved_squares = moved;
        self.state.handover_fen = handover_fen;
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
    pub fn end_series(&mut self) -> Result<(), String> {
        if self.mode == GameMode::Classic || self.state.outcome.is_some() {
            return Err("Досрочное завершение серии сейчас недоступно".into());
        }
        let fen = self
            .state
            .handover_fen
            .as_deref()
            .ok_or("Сначала сделайте ход по карте")?;
        let setup = fen
            .parse::<Fen>()
            .map_err(|_| "Некорректная позиция".to_string())?
            .into_setup();
        let next = from_setup(setup)?;
        self.checkpoint();
        self.state.event = Some(HistoryAction {
            player: player_name(self.state.position.turn()).into(),
            card: self.state.active,
            kind: "end_series".into(),
            label: "Серия завершена досрочно".into(),
            from: None,
            to: None,
            forfeited_moves: self.state.remaining,
        });
        self.state.position = next;
        self.finish_card();
        Ok(())
    }
    fn restored_position(&self, role: Role, square: Square) -> Result<Chess, String> {
        let s = &self.state;
        let card = s.active.ok_or("Сначала вытяните карту")?;
        if s.outcome.is_some()
            || !card.rank.can_restore()
            || (role == Role::Queen && card.rank != Rank::K)
            || role == Role::King
            || (s.new_card_rules() && card.rank == Rank::J && role == Role::Rook)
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
        if role == Role::Queen && self.queen_restore_used(piece.color) {
            return Err("Ферзя уже восстанавливали. Дождитесь перемешивания своей колоды.".into());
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
        if self.mode == GameMode::Classic {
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

    fn legacy_game() -> Game {
        let mut game = Game::default();
        game.state.deck = Deck::default();
        game.state.black_deck = None;
        game
    }

    fn force_card(game: &mut Game, rank: Rank) {
        let cards = &mut game.state.deck.draw;
        let index = cards.iter().position(|c| c.rank == rank).unwrap();
        let last = cards.len() - 1;
        cards.swap(index, last);
    }
    fn custom(fen: &str, rank: Rank) -> Game {
        let mut game = legacy_game();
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
        let mut game = legacy_game();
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
        assert_eq!(
            game.play("h2h8", false).unwrap(),
            Some(SeriesConfirmation {
                forfeited_moves: 2,
                reason: SeriesEndReason::Check
            })
        );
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
        let mut game = legacy_game();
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
            let mut game = legacy_game();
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
        let mut game = legacy_game();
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
        let mut game = legacy_game();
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
        assert_eq!(
            game.play("h1h8", false).unwrap(),
            Some(SeriesConfirmation {
                forfeited_moves: 3,
                reason: SeriesEndReason::Check
            })
        );
        assert_eq!(game.view().history.len(), 1);
        game.play("h1h8", true).unwrap();
        assert_eq!(game.view().history.len(), 2);
        assert_eq!(game.view().history[1].action.forfeited_moves, 3);
        assert!(game.view().history[1].action.label.contains("Шах"));
    }
    #[test]
    fn persisted_game_keeps_captures_history_and_rng_state() {
        let mut game = legacy_game();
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
        assert_eq!(promoted.moves, 6);
        assert_eq!(stats.comparison.white.captures, 5);
        assert_eq!(stats.comparison.white.rampages, 1);
        assert_eq!(stats.comparison.white.moves_by_role.get(&'P'), Some(&5));
        assert_eq!(stats.comparison.white.moves_by_role.get(&'Q'), Some(&1));
        assert_eq!(stats.comparison.black.captures, 0);
        assert_eq!(stats.pressure.samples, 11);
        assert!(stats.comparison.white.cards.is_empty());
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
        for (start, end, moves) in [
            ("e1", "g1", 1),
            ("h1", "f1", 0),
            ("e8", "c8", 1),
            ("a8", "d8", 0),
        ] {
            let piece = stats
                .pieces
                .iter()
                .find(|p| p.start_square == start)
                .unwrap();
            assert_eq!(piece.square.as_deref(), Some(end));
            assert_eq!(piece.moves, moves);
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
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(
            (stats.comparison.white.checks, stats.comparison.black.checks),
            (0, 1)
        );
        assert_eq!(stats.pressure.samples, 4);
        assert!(
            stats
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
        let mut game = Game::default();
        game.state.deck = Deck::default();
        let mut value = serde_json::to_value(&game).unwrap();
        value.as_object_mut().unwrap().remove("mode");
        let state = value["state"].as_object_mut().unwrap();
        for field in ["black_deck", "moved_squares", "handover_fen"] {
            state.remove(field);
        }
        let mut loaded: Game = serde_json::from_value(value).unwrap();
        assert_eq!(loaded.view().mode, GameMode::Cards);
        assert!(loaded.view().player_decks.is_none());
        assert_eq!(loaded.view().deck_remaining, 28);
        assert!(loaded.view().can_draw);
        assert!(loaded.view().legal_moves.is_empty());
        loaded.draw_card().unwrap();
        assert!(loaded.view().history[0].action.card.is_some());
    }
}

#[cfg(test)]
mod balanced_card_tests {
    use super::*;

    fn draw(game: &mut Game, rank: Rank) {
        let color = game.state.position.turn();
        let cards = &mut game.state.deck_for_mut(color).draw;
        let index = cards.iter().position(|card| card.rank == rank).unwrap();
        let last = cards.len() - 1;
        cards.swap(index, last);
        game.draw_card().unwrap();
    }

    fn custom(fen: &str, rank: Rank) -> Game {
        let mut game = Game::default();
        game.state.position = fen
            .parse::<Fen>()
            .unwrap()
            .into_position(CastlingMode::Standard)
            .unwrap();
        draw(&mut game, rank);
        game
    }

    #[test]
    fn queen_restoration_is_limited_per_player_and_deck_cycle() {
        let mut game = custom("3r3k/8/8/8/8/8/8/7K w - - 0 1", Rank::K);
        game.state.captured.extend([
            Piece {
                color: Color::White,
                role: Role::Queen,
            },
            Piece {
                color: Color::White,
                role: Role::Knight,
            },
            Piece {
                color: Color::Black,
                role: Role::Queen,
            },
        ]);
        game.restore("q", "d1").unwrap();
        assert!(!game.view().queen_restore_used);
        game.undo();
        assert!(!game.view().queen_restore_used);
        game.redo();
        assert!(game.queen_restore_used(Color::White));

        draw(&mut game, Rank::J);
        game.play("d8d1", true).unwrap();
        draw(&mut game, Rank::J);
        game.play("h1h2", true).unwrap();
        draw(&mut game, Rank::Q);
        game.play("d1d8", true).unwrap();
        draw(&mut game, Rank::K);
        let mut game: Game = serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        let view = game.view();
        assert!(view.queen_restore_used);
        assert!(view.restore_options.iter().all(|option| option.role != "q"));
        assert!(game.restore("q", "d1").is_err());
        assert_eq!(game.view().history_index, view.history_index);
        game.restore("n", "b1").unwrap();
        draw(&mut game, Rank::K);
        game.play("d8c8", true).unwrap();

        // Exhaust the draw pile and force K as the first draw of the new cycle.
        game.state.deck.draw.clear();
        game.state.deck.discard.retain(|card| card.rank == Rank::K);
        game.draw_card().unwrap();
        assert_eq!(game.state.deck.shuffles, 1);
        assert!(!game.view().queen_restore_used);
        game.restore("q", "d1").unwrap();
        draw(&mut game, Rank::K);
        game.restore("q", "d8").unwrap();
        assert!(game.queen_restore_used(Color::Black));
        assert!(game.queen_restore_used(Color::White));
    }

    #[test]
    fn card_modes_offer_all_four_promotions() {
        for mode in [GameMode::Cards, GameMode::SevenHands] {
            for (fen, path, target) in [
                ("4k3/P7/8/8/8/8/8/4K3 w - - 0 1", "a7a8", Square::A8),
                ("4k3/8/8/8/8/8/1p6/R3K3 b - - 0 1", "b2a1", Square::A1),
            ] {
                let mut game = Game::new(mode);
                game.state.position = fen
                    .parse::<Fen>()
                    .unwrap()
                    .into_position(CastlingMode::Standard)
                    .unwrap();
                let color = game.state.position.turn();
                if mode == GameMode::SevenHands {
                    game.play_hand_card(game.state.hands.get(color).cards[0])
                        .unwrap();
                } else {
                    draw(&mut game, Rank::J);
                }
                let legal = game.view().legal_moves;
                for role in [Role::Queen, Role::Rook, Role::Bishop, Role::Knight] {
                    let uci = format!("{path}{}", role.char());
                    assert!(legal.contains(&uci));
                    game.play(&uci, true).unwrap();
                    assert_eq!(
                        game.state.position.board().piece_at(target),
                        Some(Piece { color, role })
                    );
                    game.undo();
                }
            }
        }
    }

    #[test]
    fn card_statistics_count_captures_and_restart_streak_after_restoration() {
        let mut game = custom("2r1k3/8/8/2pp4/3p4/4P3/8/4K3 w - - 0 1", Rank::Four);
        assert!(game.play("e3d4", false).unwrap().is_some());
        assert!(game.view().classic_stats.unwrap().last_capture.is_none());
        game.play("e3d4", true).unwrap();
        let capture = game.view().classic_stats.unwrap().last_capture.unwrap();
        assert!(capture.first_blood);
        assert_eq!((capture.kills, capture.streak), (1, 1));
        draw(&mut game, Rank::J);
        game.play("e8f8", false).unwrap();
        draw(&mut game, Rank::Two);
        game.play("d4c5", true).unwrap();
        let capture = game.view().classic_stats.unwrap().last_capture.unwrap();
        assert_eq!((capture.kills, capture.streak), (2, 2));
        draw(&mut game, Rank::J);
        game.play("c8c5", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|piece| piece.start_square == "e3")
            .unwrap();
        assert_eq!((pawn.kills, pawn.deaths, pawn.streak), (2, 1, 0));
        assert!(pawn.square.is_none());
        let material_before = stats.material.last().unwrap().balance;
        draw(&mut game, Rank::J);
        game.restore("p", "e2").unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|piece| piece.start_square == "e3")
            .unwrap();
        assert_eq!((pawn.kills, pawn.deaths, pawn.streak), (2, 1, 0));
        assert_eq!(pawn.moves, 2);
        assert_eq!(pawn.square.as_deref(), Some("e2"));
        assert_eq!(stats.material.last().unwrap().balance, material_before + 1);
        assert_eq!(stats.comparison.white.captures, 2);
        assert_eq!(stats.comparison.black.captures, 1);
        assert_eq!(stats.comparison.white.restored, 1);
        assert_eq!(stats.comparison.black.restored, 0);
        let white_jack = stats
            .comparison
            .white
            .cards
            .iter()
            .find(|card| card.rank == Rank::J)
            .unwrap();
        assert_eq!((white_jack.plays, white_jack.points), (1, 1));
        assert_eq!(stats.pressure.samples, 5);
        assert!(stats.last_capture.is_none());
        game.undo();
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.white.restored, 0);
        assert_eq!(stats.pressure.samples, 4);
        assert!(
            stats
                .pieces
                .iter()
                .find(|piece| piece.start_square == "e3")
                .unwrap()
                .square
                .is_none()
        );
        game.redo();
        draw(&mut game, Rank::Q);
        game.play("c5c4", false).unwrap();
        draw(&mut game, Rank::A);
        game.play("e2e4", false).unwrap();
        game.end_series().unwrap();
        draw(&mut game, Rank::Q);
        game.play("c4b4", false).unwrap();
        draw(&mut game, Rank::K);
        game.play("e4d5", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        let pawn = stats
            .pieces
            .iter()
            .find(|piece| piece.start_square == "e3")
            .unwrap();
        assert_eq!(
            (pawn.kills, pawn.deaths, pawn.streak, pawn.pawn_distance),
            (3, 1, 1, 5)
        );
        let capture = stats.last_capture.unwrap();
        assert_eq!(
            (capture.kills, capture.streak, capture.first_blood),
            (3, 1, false)
        );
        let restored: Game = serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        assert_eq!(
            serde_json::to_value(restored.view()).unwrap(),
            serde_json::to_value(game.view()).unwrap()
        );
    }

    #[test]
    fn card_mate_is_recorded_only_after_the_defenders_draw() {
        let mut game = custom("7k/5Q2/6K1/8/8/8/8/8 w - - 0 1", Rank::J);
        game.play("f7g7", false).unwrap();
        assert!(game.state.position.is_checkmate());
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.white.checks, 1);
        assert_eq!(stats.comparison.white.cards[0].points, 1);
        assert!(
            !game
                .view()
                .classic_stats
                .unwrap()
                .pieces
                .iter()
                .any(|piece| piece.checkmate)
        );
        draw(&mut game, Rank::Two);
        assert!(game.view().outcome.is_some());
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.white.cards[0].points, 11);
        assert!(stats.comparison.black.cards.is_empty());
        assert_eq!(stats.pressure.samples, 1);
        assert!(
            game.view()
                .classic_stats
                .unwrap()
                .pieces
                .iter()
                .find(|piece| piece.start_square == "f7")
                .unwrap()
                .checkmate
        );
        game.undo();
        assert!(
            !game
                .view()
                .classic_stats
                .unwrap()
                .pieces
                .iter()
                .any(|piece| piece.checkmate)
        );
    }

    #[test]
    fn comparison_counts_card_series_once_and_ignores_rejected_card() {
        let mut game = Game::default();
        draw(&mut game, Rank::Four);
        assert!(
            game.view()
                .classic_stats
                .unwrap()
                .comparison
                .white
                .cards
                .is_empty()
        );
        for uci in ["g1f3", "b1c3", "e2e4", "d2d4"] {
            game.play(uci, false).unwrap();
        }
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.white.cards[0].plays, 1);
        assert_eq!(stats.pressure.samples, 4);
        game.undo();
        assert_eq!(game.view().classic_stats.unwrap().pressure.samples, 3);
        game.redo();
        draw(&mut game, Rank::J);
        let cards = &mut game.state.black_deck.as_mut().unwrap().draw;
        let index = cards.iter().position(|card| card.rank == Rank::Q).unwrap();
        let last = cards.len() - 1;
        cards.swap(index, last);
        game.redraw_card().unwrap();
        game.play("e7e5", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.black.cards.len(), 1);
        assert_eq!(stats.comparison.black.cards[0].rank, Rank::Q);
        assert_eq!(stats.comparison.black.cards[0].plays, 1);
        draw(&mut game, Rank::Four);
        game.play("f3g5", false).unwrap();
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.comparison.white.cards.len(), 1);
        assert_eq!(stats.comparison.white.cards[0].plays, 2);
        assert_eq!(stats.pressure.samples, 6);
    }

    #[test]
    fn separate_decks_and_distinct_pieces_survive_history_and_save() {
        let mut game = Game::default();
        let decks = game.view().player_decks.unwrap();
        for (deck, suits) in [
            (decks.white, [Suit::Hearts, Suit::Diamonds]),
            (decks.black, [Suit::Clubs, Suit::Spades]),
        ] {
            assert_eq!(deck.deck_remaining, 14);
            for rank in [
                Rank::A,
                Rank::Two,
                Rank::Three,
                Rank::Four,
                Rank::J,
                Rank::Q,
                Rank::K,
            ] {
                for suit in suits {
                    assert_eq!(
                        deck.remaining_cards
                            .iter()
                            .filter(|card| card.rank == rank && card.suit == suit)
                            .count(),
                        1
                    );
                }
            }
        }
        draw(&mut game, Rank::Four);
        game.play("g1f3", false).unwrap();
        assert!(!game.view().legal_moves.contains(&"f3g1".into()));
        assert!(game.play("f3g1", false).is_err());
        assert_eq!(game.view().moved_squares, vec!["f3"]);
        let mut game: Game = serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        assert!(game.play("f3g1", false).is_err());
        game.undo();
        assert!(game.view().moved_squares.is_empty());
        game.redo();
        assert_eq!(game.view().moved_squares, vec!["f3"]);
        for uci in ["b1c3", "e2e4", "d2d4"] {
            game.play(uci, false).unwrap();
        }
        let decks = game.view().player_decks.unwrap();
        assert_eq!(
            (decks.white.deck_remaining, decks.white.discard_count),
            (13, 1)
        );
        assert_eq!(
            (decks.black.deck_remaining, decks.black.discard_count),
            (14, 0)
        );
        draw(&mut game, Rank::A);
        assert_eq!(game.view().moves_remaining, 2);
        game.play("g8f6", false).unwrap();
        assert!(game.view().legal_moves.contains(&"f6g8".into()));
        assert!(game.view().legal_moves.contains(&"b8c6".into()));
        game.play("b8c6", false).unwrap();
        assert_eq!(game.state.position.turn(), Color::White);
        assert_eq!(game.view().player_decks.unwrap().black.discard_count, 1);
    }

    #[test]
    fn ace_can_move_the_same_piece_twice_or_two_different_pieces() {
        for second in ["f3g1", "b1c3"] {
            let mut game = Game::default();
            draw(&mut game, Rank::A);
            game.play("g1f3", false).unwrap();
            assert!(game.view().legal_moves.contains(&second.into()));
            assert!(!game.view().can_redraw);
            assert!(game.redraw_card().is_err());
            game.play(second, false).unwrap();
            assert_eq!(game.state.position.turn(), Color::Black);
            assert!(game.view().can_draw);
        }
    }

    #[test]
    fn redraw_is_independent_per_player_and_tracks_history() {
        let mut game = Game::default();
        assert!(game.redraw_card().is_err());
        draw(&mut game, Rank::J);
        let original = game.state.active.unwrap();
        let before = game.view().fen;
        // Put a four on top so the replacement also tests the new move allowance.
        let cards = &mut game.state.deck.draw;
        let index = cards
            .iter()
            .position(|card| card.rank == Rank::Four)
            .unwrap();
        let last = cards.len() - 1;
        cards.swap(index, last);
        let replacement = cards[last];
        assert!(game.view().can_redraw);
        game.redraw_card().unwrap();
        assert_eq!(game.view().fen, before);
        assert_eq!(game.state.active, Some(replacement));
        assert_eq!(game.state.remaining, 4);
        assert_eq!(game.state.deck.discard, vec![original]);
        assert_eq!(game.state.deck.draw.len(), 12);
        assert_eq!(game.state.discarded[0].player, "white");
        assert_eq!(game.view().history.last().unwrap().action.kind, "redraw");
        assert!(game.redraws_used().white && !game.redraws_used().black);
        assert!(!game.view().can_redraw);
        assert!(game.redraw_card().is_err());
        game.undo();
        assert!(game.view().can_redraw);
        assert_eq!(game.state.active, Some(original));
        game.redo();
        assert!(!game.view().can_redraw);
        let mut game: Game = serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        assert!(game.redraw_card().is_err());
        game.play("e2e4", false).unwrap();
        game.end_series().unwrap();
        draw(&mut game, Rank::Q);
        let black_original = game.state.active.unwrap();
        assert!(game.view().can_redraw);
        game.redraw_card().unwrap();
        assert!(game.redraws_used().black);
        assert_eq!(
            game.state.deck_for(Color::Black).discard,
            vec![black_original]
        );
        assert_eq!(game.state.deck.discard.len(), 2);
        assert!(game.redraw_card().is_err());
        game.reset();
        assert!(!game.redraws_used().white && !game.redraws_used().black);
        assert!(Game::new(GameMode::Classic).redraw_card().is_err());
    }

    #[test]
    fn redraw_at_deck_boundary_does_not_recycle_rejected_card() {
        let mut game = Game::default();
        draw(&mut game, Rank::Two);
        let original = game.state.active.unwrap();
        let other_cards = std::mem::take(&mut game.state.deck.draw);
        game.state.deck.discard.extend(other_cards.iter().copied());
        game.state
            .discarded
            .extend(other_cards.into_iter().map(|card| DiscardedCard {
                card,
                player: "white".into(),
            }));
        game.redraw_card().unwrap();
        assert_ne!(game.state.active, Some(original));
        assert_eq!(game.state.deck.discard, vec![original]);
        assert_eq!(game.state.discarded.len(), 1);
        assert_eq!(game.state.deck.draw.len(), 12);
        assert_eq!(game.state.deck.shuffles, 1);
        assert_eq!(game.state.deck_for(Color::Black).draw.len(), 14);
        assert!(game.view().can_redraw);
        assert!(!game.redraws_used().white);
        game.redraw_card().unwrap();
        assert!(game.redraws_used().white);
        assert!(game.redraw_card().is_err());
        game.undo();
        assert!(game.view().can_redraw);
        game.redo();
        assert!(!game.view().can_redraw);
    }

    fn finish_with_knight(game: &mut Game, round: usize) {
        let uci = match (game.state.position.turn(), round % 2) {
            (Color::White, 0) => "g1f3",
            (Color::White, _) => "f3g1",
            (Color::Black, 0) => "g8f6",
            (Color::Black, _) => "f6g8",
        };
        game.play(uci, false).unwrap();
        if game.view().can_end_series {
            game.end_series().unwrap();
        }
    }

    #[test]
    fn each_players_redraw_resets_only_when_their_deck_is_shuffled() {
        let mut game = Game::default();
        for round in 0..13 {
            for color in [Color::White, Color::Black] {
                game.draw_card().unwrap();
                if round == 0 {
                    assert!(game.view().can_redraw);
                    game.redraw_card().unwrap();
                }
                assert!(game.redraws_used().used(color));
                assert!(!game.view().can_redraw);
                finish_with_knight(&mut game, round);
            }
        }
        assert!(game.state.deck.draw.is_empty());
        assert!(game.state.deck_for(Color::Black).draw.is_empty());
        game.draw_card().unwrap();
        assert_eq!(game.state.deck.shuffles, 1);
        assert!(game.view().can_redraw);
        assert!(!game.redraws_used().white && game.redraws_used().black);
        game.undo();
        assert!(game.redraws_used().white && game.redraws_used().black);
        game.redo();
        assert!(game.view().can_redraw);

        // Older saved games still contain the former match-wide flags. The current
        // cycle is reconstructed from history rather than those obsolete flags.
        let mut saved = serde_json::to_value(&game).unwrap();
        saved["state"]["redraws_used"] = serde_json::json!({"white": true, "black": true});
        let mut game: Game = serde_json::from_value(saved).unwrap();
        assert!(game.view().can_redraw);
        game.redraw_card().unwrap();
        assert!(game.redraws_used().white && game.redraws_used().black);
        finish_with_knight(&mut game, 13);
        game.draw_card().unwrap();
        assert_eq!(game.state.deck_for(Color::Black).shuffles, 1);
        assert!(game.view().can_redraw);
        assert!(game.redraws_used().white && !game.redraws_used().black);
    }

    #[test]
    fn unused_redraws_never_accumulate_across_shuffles() {
        let mut game = Game::default();
        for round in 0..28 {
            for _ in [Color::White, Color::Black] {
                game.draw_card().unwrap();
                assert!(game.view().can_redraw);
                finish_with_knight(&mut game, round);
            }
        }
        assert_eq!(game.state.deck.shuffles, 1);
        game.draw_card().unwrap();
        assert_eq!(game.state.deck.shuffles, 2);
        assert!(game.view().can_redraw);
        game.redraw_card().unwrap();
        assert!(game.redraws_used().white);
        assert!(!game.view().can_redraw);
        assert!(game.redraw_card().is_err());
    }

    #[test]
    fn capture_and_check_end_series_with_confirmation() {
        for (fen, uci, reason) in [
            (
                "4k3/8/8/8/8/8/p7/R3K3 w - - 0 1",
                "a1a2",
                SeriesEndReason::Capture,
            ),
            (
                "4k3/8/8/8/8/8/8/4K2R w - - 0 1",
                "h1h8",
                SeriesEndReason::Check,
            ),
        ] {
            let mut game = custom(fen, Rank::Four);
            let before = game.view().fen;
            assert_eq!(
                game.play(uci, false).unwrap(),
                Some(SeriesConfirmation {
                    forfeited_moves: 3,
                    reason
                })
            );
            assert_eq!(game.view().fen, before);
            assert!(game.play(uci, true).unwrap().is_none());
            assert!(game.view().can_draw);
            assert_eq!(game.state.position.turn(), Color::Black);
            assert_eq!(
                game.view().history.last().unwrap().action.forfeited_moves,
                3
            );
            assert_eq!(game.view().player_decks.unwrap().white.discard_count, 1);
        }
    }

    #[test]
    fn face_cards_have_distinct_restoration_limits() {
        for (rank, allowed) in [(Rank::J, "pnb"), (Rank::Q, "pnbr"), (Rank::K, "pnbrq")] {
            let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", rank);
            game.state.captured = [
                Role::Pawn,
                Role::Knight,
                Role::Bishop,
                Role::Rook,
                Role::Queen,
                Role::King,
            ]
            .map(|role| Piece {
                color: Color::White,
                role,
            })
            .to_vec();
            for (role, square) in [
                ("p", "a2"),
                ("n", "b1"),
                ("b", "c1"),
                ("r", "a1"),
                ("q", "d1"),
                ("k", "e1"),
            ] {
                let mut candidate = game.clone();
                assert_eq!(
                    candidate.restore(role, square).is_ok(),
                    allowed.contains(role)
                );
            }
        }
    }

    #[test]
    fn castling_consumes_both_pieces_for_number_cards() {
        let mut game = custom("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", Rank::Four);
        game.play("e1g1", false).unwrap();
        assert_eq!(game.view().moved_squares, vec!["g1", "f1"]);
        assert!(
            game.view()
                .legal_moves
                .iter()
                .all(|uci| uci.starts_with("a1"))
        );
    }

    #[test]
    fn early_end_preserves_en_passant_and_history() {
        let mut game = custom("4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1", Rank::Two);
        assert!(game.end_series().is_err());
        game.play("e2e4", false).unwrap();
        assert!(game.view().can_end_series);
        game.end_series().unwrap();
        assert_eq!(game.state.position.turn(), Color::Black);
        game.undo();
        assert!(game.view().can_end_series);
        game.redo();
        draw(&mut game, Rank::J);
        assert!(game.view().legal_moves.contains(&"d4e3".into()));
    }

    #[test]
    fn no_eligible_piece_automatically_ends_card() {
        let mut game = custom("4k3/8/8/8/8/8/8/4K3 w - - 0 1", Rank::Four);
        game.play("e1d1", false).unwrap();
        assert!(game.view().can_draw);
        assert_eq!(game.state.position.turn(), Color::Black);
    }

    #[test]
    fn independent_deck_recycling_keeps_other_players_discard() {
        let mut game = Game::default();
        for color in [Color::White, Color::Black] {
            let deck = game.state.deck_for_mut(color);
            let cards = if color == Color::White {
                std::mem::take(&mut deck.draw)
            } else {
                vec![deck.draw.pop().unwrap()]
            };
            deck.discard.extend(cards.iter().copied());
            game.state
                .discarded
                .extend(cards.into_iter().map(|card| DiscardedCard {
                    card,
                    player: player_name(color).into(),
                }));
        }
        game.draw_card().unwrap();
        let decks = game.view().player_decks.unwrap();
        assert_eq!(
            (
                decks.white.deck_remaining,
                decks.white.discard_count,
                decks.white.shuffle_count
            ),
            (13, 0, 1)
        );
        assert_eq!(
            (
                decks.black.deck_remaining,
                decks.black.discard_count,
                decks.black.shuffle_count
            ),
            (13, 1, 0)
        );
        assert_eq!(game.view().discarded_cards.len(), 1);
        assert_eq!(game.view().discarded_cards[0].player, "black");
    }
}

#[cfg(test)]
mod seven_hands_tests {
    use super::*;

    #[test]
    fn deals_independent_hands_and_exchanges_without_losing_cards() {
        let mut game = Game::new(GameMode::SevenHands);
        let white = game.state.hands.white.cards.clone();
        let black = game.state.hands.black.cards.clone();
        assert_eq!((white.len(), black.len()), (7, 7));
        assert_eq!(game.view().deck_remaining, 14);
        assert!(game.play("e2e4", false).is_err());
        assert!(game.draw_card().is_err());
        assert!(game.play_hand_card(black[0]).is_err());
        assert!(game.exchange_hand(&[white[0], white[0]]).is_err());
        assert!(game.exchange_hand(&white[..3]).is_err());
        assert_eq!(game.view().history_index, 0);

        game.exchange_hand(&white[..2]).unwrap();
        assert_eq!(game.state.hands.white.cards.len(), 7);
        assert_eq!(&game.state.hands.white.cards[2..], &white[2..]);
        for card in &white[..2] {
            assert!(game.state.deck.draw.contains(card));
            assert!(!game.state.hands.white.cards.contains(card));
        }
        assert!(game.state.deck.discard.is_empty());
        assert_eq!(game.state.hands.black.cards, black);
        assert!(game.exchange_hand(&[white[2]]).is_err());
        game.undo();
        assert_eq!(game.state.hands.white.cards, white);
        game.redo();
        let mut game: Game = serde_json::from_str(&serde_json::to_string(&game).unwrap()).unwrap();
        assert!(!game.view().player_hands.unwrap().white.can_exchange);
        let view = game.room_view("white");
        let hands = view.player_hands.unwrap();
        assert_eq!(hands.white.cards.len(), 7);
        assert_eq!(hands.black.count, 7);
        assert!(hands.black.cards.is_empty());
        assert!(view.player_decks.unwrap().black.remaining_cards.is_empty());
        assert_eq!(view.remaining_cards.len(), 7);

        game.play_hand_card(white[2]).unwrap();
        assert_eq!(game.view().active_card, Some(white[2]));
        assert_eq!(game.view().moves_remaining, white[2].rank.moves());
        assert_eq!(game.state.hands.white.cards.len(), 6);
        assert!(game.redraw_card().is_err());
        assert!(game.play_hand_card(white[3]).is_err());
    }

    #[test]
    fn refills_after_seven_cards_and_recycles_each_deck_independently() {
        let mut game = Game::new(GameMode::SevenHands);
        let initial_cards = game.state.hands.white.cards[..2].to_vec();
        game.exchange_hand(&initial_cards).unwrap();
        assert!(!game.view().player_hands.unwrap().white.can_exchange);
        for turn in 0..28 {
            let color = game.state.position.turn();
            let card = game.state.hands.get(color).cards[0];
            game.play_hand_card(card).unwrap();
            let uci = match (color, turn / 2 % 2) {
                (Color::White, 0) => "g1f3",
                (Color::White, _) => "f3g1",
                (Color::Black, 0) => "g8f6",
                (Color::Black, _) => "f6g8",
            };
            game.play(uci, false).unwrap();
            if game.view().can_end_series {
                game.end_series().unwrap();
            }
            for color in [Color::White, Color::Black] {
                let deck = game.state.deck_for(color);
                let hand = game.state.hands.get(color);
                let all: Vec<_> = deck
                    .draw
                    .iter()
                    .chain(&deck.discard)
                    .chain(&hand.cards)
                    .collect();
                assert_eq!(all.len(), 14);
                for card in &all {
                    assert_eq!(all.iter().filter(|other| other == &card).count(), 1);
                }
            }
            if turn == 12 {
                assert_eq!(game.state.hands.white.cards.len(), 7);
                assert!(!game.view().player_hands.unwrap().white.can_exchange);
                assert_eq!(game.state.hands.black.cards.len(), 1);
                assert_eq!(game.state.deck.draw.len(), 0);
            }
            if turn == 13 || turn == 14 {
                // Black skipped the initial exchange, white used it. Neither can exchange now.
                let color = game.state.position.turn();
                let cards = game.state.hands.get(color).cards[..2].to_vec();
                assert!(!game.state.can_exchange(color));
                assert!(game.exchange_hand(&cards).is_err());
                assert_eq!(game.state.deck_for(color).shuffles, 0);
            }
            if turn == 26 {
                let hands = game.view().player_hands.unwrap();
                assert!(hands.white.can_exchange && !hands.black.can_exchange);
                assert_eq!(game.state.deck.shuffles, 1);
                assert_eq!(game.state.black_deck.as_ref().unwrap().shuffles, 0);
            }
        }
        assert_eq!(game.view().shuffle_count, 2);
        assert_eq!(game.view().discard_count, 0);
        assert_eq!(game.view().deck_remaining, 14);
        assert_eq!(game.view().player_hands.unwrap().black.count, 7);
        let stats = game.view().classic_stats.unwrap();
        assert_eq!(stats.pressure.samples, 28);
        assert_eq!(
            stats
                .comparison
                .white
                .cards
                .iter()
                .map(|card| card.plays)
                .sum::<usize>(),
            14
        );
        assert_eq!(
            stats
                .comparison
                .black
                .cards
                .iter()
                .map(|card| card.plays)
                .sum::<usize>(),
            14
        );
        let new_cards = game.state.hands.white.cards[..2].to_vec();
        game.exchange_hand(&new_cards).unwrap();
        let hands = game.view().player_hands.unwrap();
        assert!(!hands.white.can_exchange);
        assert!(hands.black.can_exchange);
        game.reset();
        assert_eq!(game.view().mode, GameMode::SevenHands);
        assert_eq!(game.view().shuffle_count, 0);
    }

    #[test]
    fn restoring_the_queen_with_the_last_card_spends_the_old_cycle() {
        let mut game = Game::new(GameMode::SevenHands);
        game.state.position = "7k/8/8/8/8/8/8/7K w - - 0 1"
            .parse::<Fen>()
            .unwrap()
            .into_position(CastlingMode::Standard)
            .unwrap();
        game.state.captured.push(Piece {
            color: Color::White,
            role: Role::Queen,
        });
        let deck = &mut game.state.deck;
        deck.discard.append(&mut deck.draw);
        deck.discard.append(&mut game.state.hands.white.cards);
        let index = deck
            .discard
            .iter()
            .position(|card| card.rank == Rank::K)
            .unwrap();
        let king = deck.discard.remove(index);
        game.state.hands.white.cards.push(king);
        game.play_hand_card(king).unwrap();
        game.restore("q", "d1").unwrap();
        assert_eq!(game.state.deck.shuffles, 1);
        assert!(!game.queen_restore_used(Color::White));
        assert!(game.state.can_exchange(Color::White));
    }
}
