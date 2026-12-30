//! Build pronunciations only for the current request. Restore the spelling of
//! whole matched phrases, never substrings or fuzzy matches.
use crate::pronunciation::{numbers, russian};
use std::collections::HashMap;

struct Spelling {
    title: String,
    personal: bool,
}

#[derive(Default)]
pub struct Lexicon {
    pub phrases: Vec<String>,
    by_words: HashMap<Vec<String>, Spelling>,
    longest: usize,
    search: bool,
}

fn tokens(text: &str) -> (Vec<String>, Vec<(usize, usize)>) {
    let mut keys = Vec::new();
    let mut offsets = Vec::new();
    let mut start = None;
    for (i, c) in text.char_indices().chain([(text.len(), ' ')]) {
        if c.is_alphanumeric() {
            start.get_or_insert(i);
        } else if (c != '\'' && c != '’')
            || !text[i + c.len_utf8()..].starts_with(char::is_alphanumeric)
        {
            if let Some(first) = start.take() {
                keys.push(text[first..i].to_lowercase().replace(['\'', '’'], ""));
                offsets.push((first, i));
            }
        }
    }
    (keys, offsets)
}

impl Lexicon {
    pub fn new(words: &[String], games: &[String], search: bool) -> Self {
        let mut lexicon = Self {
            search,
            ..Default::default()
        };
        for word in words {
            let (title, alias) = word
                .split_once('=')
                .map_or((word.as_str(), None), |(t, a)| (t.trim(), Some(a.trim())));
            if !title.is_empty() {
                if let Some(a) = alias {
                    lexicon.add(title, a, true);
                }
                lexicon.title(title, true);
            }
        }
        for game in games {
            let clean = game.replace(['®', '™', '©'], "");
            let full = clean.trim();
            let short = [":", " - ", " – ", " — ", " | "]
                .iter()
                .filter_map(|s| full.split_once(s).map(|p| p.0.trim()))
                .min_by_key(|s| s.len())
                .unwrap_or(full);
            for name in [full, short] {
                lexicon.title(name, false);
                if let Some(rest) = name
                    .get(4..)
                    .filter(|_| name[..4].eq_ignore_ascii_case("the "))
                {
                    lexicon.title(rest, false);
                }
                if full == short {
                    break;
                }
            }
        }
        lexicon
    }

    fn title(&mut self, title: &str, personal: bool) {
        let (words, _) = tokens(title);
        if words.is_empty() || words.iter().map(|w| w.chars().count()).sum::<usize>() < 3 {
            return;
        }
        self.add(title, title, personal);
        let mut reading: Vec<_> = words.iter().map(|w| russian(w)).collect();
        let mut english = words.clone();
        let mut localized = words;
        let last = english.len() - 1;
        if last > 0 {
            if let Some((digit, ru, en)) = numbers(&english[last]) {
                // Both scripts can precede a written digit or a spoken number.
                reading[last] = digit.to_string();
                english[last] = digit.to_string();
                self.add(title, &english.join(" "), personal);
                self.add(title, &reading.join(" "), personal);
                reading[last] = ru.to_string();
                english[last] = en.to_string();
                localized[last] = ru.to_string();
                self.add(title, &english.join(" "), personal);
                self.add(title, &localized.join(" "), personal);
            }
        }
        self.add(title, &reading.join(" "), personal);
    }

    fn add(&mut self, title: &str, spoken: &str, personal: bool) {
        let (parts, _) = tokens(spoken);
        if parts.is_empty() || self.by_words.contains_key(&parts) {
            return;
        }
        self.longest = self.longest.max(parts.len());
        self.phrases.push(spoken.to_string());
        self.by_words.insert(
            parts,
            Spelling {
                title: title.to_string(),
                personal,
            },
        );
    }

    pub fn format(&self, text: &str) -> String {
        let (words, ranges) = tokens(text);
        let mut output = String::new();
        let (mut i, mut copied) = (0, 0);
        while i < words.len() {
            let limit = words.len().min(i + self.longest);
            let mut next = i + 1;
            for end in (i + 1..=limit).rev() {
                let Some(entry) = self.by_words.get(&words[i..end]) else {
                    continue;
                };
                let (from, to) = (ranges[i].0, ranges[end - 1].1);
                if text[from..to].contains(['.', '?', '!', '…', '\n']) {
                    continue;
                }
                if self.search && i == 0 && end == words.len() {
                    // Drop ASR sentence punctuation from a standalone title query.
                    return entry.title.clone();
                }
                // A library entry such as "Portal" mustn't rewrite an ordinary
                // single word inside a longer message.
                if !entry.personal
                    && (end == i + 1 || text[from..to].eq_ignore_ascii_case(&entry.title))
                {
                    continue;
                }
                output.push_str(&text[copied..from]);
                output.push_str(&entry.title);
                copied = to;
                next = end;
                break;
            }
            i = next;
        }
        output.push_str(&text[copied..]);
        output
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn variant_needs_a_full_match() {
        let lex = Lexicon::new(
            &[],
            &["The Witcher® 3: Wild Hunt".into(), "Portal".into()],
            true,
        );
        for query in ["Витчер три.", "витчер 3...", "Witcher three?", "Witcher 3!"] {
            assert_eq!(lex.format(query), "Witcher 3");
        }
        assert_eq!(lex.format("Запусти Витчер три."), "Запусти Witcher 3.");
        for chat in [
            "Добрый вечер.",
            "Вечер три.",
            "Витчер тридцать.",
            "Портал для сотрудников.",
            "Витчер. Три раза.",
            "Привет, Витчер!",
        ] {
            assert_eq!(lex.format(chat), chat);
        }
        assert_eq!(Lexicon::default().format("Витчер три."), "Витчер три.");
    }

    #[test]
    fn explicit_spelling_wins_and_chat_keeps_punctuation() {
        let lex = Lexicon::new(
            &["DeckBuddy = друг дека".into(), "DOTA 2".into()],
            &["Dota 2".into()],
            false,
        );
        assert_eq!(
            lex.format("Привет, друг дека! Дота два?"),
            "Привет, DeckBuddy! DOTA 2?"
        );
        assert_eq!(lex.format("Дота 2."), "DOTA 2.");
        assert_eq!(
            lex.format("Поиграем в доту вечером."),
            "Поиграем в доту вечером."
        );
    }

    #[test]
    fn series_numbers_and_common_phrases() {
        let lex = Lexicon::new(&[], &["Dark Souls III".into(), "The Bridge".into()], true);
        assert_eq!(lex.format("Дарк соулс 3."), "Dark Souls III");
        assert_eq!(lex.format("dark souls three"), "Dark Souls III");
        assert_eq!(lex.format("Cross the bridge."), "Cross the bridge.");
    }

    #[test]
    fn longer_title_wins_without_corrupting_unicode() {
        let lex = Lexicon::new(
            &[],
            &[
                "No Man’s Sky".into(),
                "Baldur's Gate 3".into(),
                "Игра 🎮".into(),
                "Portal 2".into(),
                "Portal 2 - Test".into(),
            ],
            true,
        );
        assert_eq!(lex.format("No man's sky..."), "No Man’s Sky");
        assert_eq!(lex.format("Балдурс гейт 3"), "Baldur's Gate 3");
        assert_eq!(lex.format("Portal 2 test"), "Portal 2 - Test");
    }
}
