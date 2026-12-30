//! Local, bounded hints. Names never enter argv, logs, or model weights.
use serde::Deserialize;
use std::io::{self, Read};

const MAX_HEADER: usize = 32768;

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Hints {
    strength: u8,
    pub search: bool,
    games: Vec<String>,
    words: Vec<String>,
}

impl Hints {
    pub fn read(input: &mut impl Read) -> io::Result<Self> {
        let invalid = || io::Error::new(io::ErrorKind::InvalidData, "invalid hint header");
        let mut size = [0; 4];
        input.read_exact(&mut size)?;
        let len = u32::from_le_bytes(size) as usize;
        if !(1..=MAX_HEADER).contains(&len) {
            return Err(invalid());
        }
        let mut bytes = vec![0; len];
        input.read_exact(&mut bytes)?;
        let h: Self = serde_json::from_slice(&bytes).map_err(|_| invalid())?;
        if !(1..=3).contains(&h.strength)
            || h.games.len() > 96
            || h.words.len() > 32
            || h.games.iter().chain(&h.words).any(|s| {
                s.trim().is_empty() || s.chars().count() > 80 || s.chars().any(char::is_control)
            })
        {
            return Err(invalid());
        }
        Ok(h)
    }

    pub fn weight(&self) -> f32 {
        let scale = if self.search { 1.0 } else { 0.35 };
        scale * [0.0, 5.0, 9.0, 10.5][self.strength as usize]
    }

    pub fn lexicon(&self) -> crate::lexicon::Lexicon {
        crate::lexicon::Lexicon::new(&self.words, &self.games, self.search)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn header(s: &str) -> Vec<u8> {
        let mut input = (s.len() as u32).to_le_bytes().to_vec();
        input.extend(s.as_bytes());
        input
    }
    #[test]
    fn bounded_header_leaves_pcm_intact() {
        let mut bytes =
            header(r#"{"strength":2,"search":true,"games":["Witcher 3"],"words":["Дота 2"]}"#);
        bytes.extend([0, 2, 1, 0]);
        let mut src = &bytes[..];
        let hints = Hints::read(&mut src).unwrap();
        assert!(hints.lexicon().phrases.contains(&"Дота 2".to_string()));
        assert_eq!(src, &[0, 2, 1, 0]);
        for invalid in [
            vec![],
            vec![0xff; 4],
            vec![2, 0, 0, 0, 1],
            header("{}"),
            header(r#"{"strength":4,"search":true,"games":[],"words":[]}"#),
        ] {
            assert!(Hints::read(&mut &invalid[..]).is_err());
        }
    }
}
