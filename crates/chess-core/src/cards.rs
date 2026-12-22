use rand::SeedableRng;
use rand::seq::SliceRandom;
use rand_chacha::ChaCha12Rng;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub enum Rank {
    #[serde(rename = "2")]
    Two,
    #[serde(rename = "3")]
    Three,
    #[serde(rename = "4")]
    Four,
    J,
    Q,
    K,
    A,
}

impl Rank {
    pub fn moves(self) -> u8 {
        match self {
            Self::Two | Self::A => 2,
            Self::Three => 3,
            Self::Four => 4,
            _ => 1,
        }
    }
    pub fn can_restore(self) -> bool {
        matches!(self, Self::J | Self::Q | Self::K)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Suit {
    Hearts,
    Diamonds,
    Clubs,
    Spades,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize, Deserialize)]
pub struct Card {
    pub rank: Rank,
    pub suit: Suit,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Deck {
    pub draw: Vec<Card>,
    pub discard: Vec<Card>,
    pub shuffles: u32,
    rng: ChaCha12Rng,
}

impl Default for Deck {
    fn default() -> Self {
        Self::with_suits(&[Suit::Hearts, Suit::Diamonds, Suit::Clubs, Suit::Spades])
    }
}

impl Deck {
    pub fn with_suits(suits: &[Suit]) -> Self {
        let mut deck = Self {
            draw: Vec::with_capacity(suits.len() * 7),
            discard: Vec::new(),
            shuffles: 0,
            rng: ChaCha12Rng::from_rng(&mut rand::rng()),
        };
        for &suit in suits {
            for rank in [
                Rank::Two,
                Rank::Three,
                Rank::Four,
                Rank::J,
                Rank::Q,
                Rank::K,
                Rank::A,
            ] {
                deck.draw.push(Card { rank, suit });
            }
        }
        deck.draw.shuffle(&mut deck.rng);
        deck
    }

    pub fn return_cards(&mut self, cards: impl IntoIterator<Item = Card>) {
        self.draw.extend(cards);
        self.draw.shuffle(&mut self.rng);
    }

    pub fn take(&mut self) -> Option<Card> {
        if self.draw.is_empty() && !self.discard.is_empty() {
            std::mem::swap(&mut self.draw, &mut self.discard);
            self.draw.shuffle(&mut self.rng);
            self.shuffles += 1;
        }
        self.draw.pop()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn contains_all_28_unique_cards_and_recycles_only_discard() {
        let mut deck = Deck::default();
        let mut seen = Vec::new();
        for _ in 0..28 {
            let card = deck.take().unwrap();
            assert!(!seen.contains(&card));
            seen.push(card);
        }
        assert!(deck.take().is_none());
        deck.discard = seen.clone();
        let first = deck.take().unwrap();
        assert!(seen.contains(&first));
        assert_eq!(deck.draw.len(), 27);
        assert!(deck.discard.is_empty());
        assert_eq!(deck.shuffles, 1);
        assert_eq!(Rank::Two.moves(), 2);
        assert_eq!(Rank::Three.moves(), 3);
        assert_eq!(Rank::Four.moves(), 4);
    }
}
