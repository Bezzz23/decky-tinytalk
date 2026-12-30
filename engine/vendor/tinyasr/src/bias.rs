// TinyTalk, 2026-12-30. Optional contextual scoring for offline TDT beam search.
//! One trie over normalized characters supports alternate splits of the same
//! word into model pieces. An unmatched prefix never earns a permanent bonus.
use alloc::{string::String, vec::Vec};

const ROOT: usize = 0;
const INSIDE_OTHER_WORD: usize = 1;

#[derive(Default)]
struct Node {
    edges: Vec<(char, usize)>,
    credit: f32,   // temporary, used to keep plausible prefixes alive
    terminal: f32, // awarded only at a word boundary or end of speech
    boundary: bool,
}

#[derive(Default, Clone, Copy)]
pub(crate) struct Cursor {
    node: usize,
    // If both "portal" and "portal 2" exist, a subsequent word can extend the
    // match or keep the shorter award. It must never collect both awards.
    shorter: f32,
    committed: bool,
}

pub(crate) struct Bias {
    nodes: Vec<Node>,
    pieces: Vec<Vec<char>>,
    common: [Vec<f32>; 2],
    pub(crate) prefer_title: bool,
}

fn normalized(s: &str) -> impl Iterator<Item = char> + '_ {
    s.chars()
        .flat_map(char::to_lowercase)
        .map(|c| if c.is_alphanumeric() { c } else { ' ' })
}

impl Bias {
    pub(crate) fn new(pieces: &[String], phrases: &[String], weight: f32) -> Option<Self> {
        if phrases.is_empty() || !weight.is_finite() || weight <= 0.0 {
            return None;
        }
        let mut nodes = vec![Node::default(), Node::default()];
        for phrase in phrases {
            let mut node = ROOT;
            let mut length = 0;
            let mut pending_space = false;
            for c in normalized(phrase) {
                if c == ' ' {
                    pending_space = node != ROOT;
                    continue;
                }
                if pending_space {
                    node = Self::edge(&mut nodes, node, ' ');
                    pending_space = false;
                }
                node = Self::edge(&mut nodes, node, c);
                length += 1;
                nodes[node].credit = nodes[node]
                    .credit
                    .max(weight * (length as f32 * 0.16).min(0.85));
            }
            if length > 0 {
                nodes[node].terminal = weight;
                nodes[node].credit = weight;
            }
        }
        if nodes.len() == 2 {
            return None;
        }
        for node in &mut nodes {
            node.edges.sort_unstable_by_key(|e| e.0);
        }
        let pieces = pieces.iter().map(|s| normalized(s).collect()).collect();
        let mut bias = Self {
            nodes,
            pieces,
            common: Default::default(),
            prefer_title: false,
        };
        // Most steps begin outside any phrase. Cache their deltas once, not
        // once per beam, frame and vocabulary entry.
        for node in [ROOT, INSIDE_OTHER_WORD] {
            let from = Cursor {
                node,
                ..Default::default()
            };
            bias.common[node] = (0..bias.pieces.len() as u32)
                .map(|id| bias.step(from, id).1)
                .collect();
        }
        Some(bias)
    }

    pub(crate) fn adjustment(&self, state: Cursor, token: u32) -> f32 {
        if state.node <= INSIDE_OTHER_WORD {
            self.common[state.node][token as usize]
        } else {
            self.step(state, token).1
        }
    }

    /// The automatic language selector may reward a whole title once. It
    /// must never reward a partial match or a word inside a longer message.
    pub(crate) fn complete(&self, tokens: impl Iterator<Item = u32>) -> f32 {
        let mut node = ROOT;
        let mut space = false;
        for id in tokens.filter(|&t| t != 0 && t != crate::text::EOU_TOKEN) {
            for &c in &self.pieces[id as usize] {
                if c == ' ' {
                    space = node != ROOT;
                    continue;
                }
                if space {
                    let Some(child) = self.next(node, ' ') else {
                        return 0.0;
                    };
                    node = child;
                    space = false;
                }
                let Some(child) = self.next(node, c) else {
                    return 0.0;
                };
                node = child;
            }
        }
        self.nodes[node].terminal
    }

    fn edge(nodes: &mut Vec<Node>, from: usize, c: char) -> usize {
        if let Some(&(_, index)) = nodes[from].edges.iter().find(|e| e.0 == c) {
            return index;
        }
        let index = nodes.len();
        let credit = nodes[from].credit;
        nodes.push(Node {
            credit,
            boundary: c == ' ',
            ..Node::default()
        });
        nodes[from].edges.push((c, index));
        index
    }

    fn next(&self, from: usize, c: char) -> Option<usize> {
        let edges = &self.nodes[from].edges;
        edges
            .binary_search_by_key(&c, |e| e.0)
            .ok()
            .map(|i| edges[i].1)
    }

    fn credit(&self, state: Cursor) -> f32 {
        self.nodes[state.node].credit.max(state.shorter)
    }

    fn earned(&self, state: Cursor) -> f32 {
        self.nodes[state.node].terminal.max(state.shorter)
    }

    /// The blank is a duration decision only. For a real token return the
    /// *change* in score, so repeated frames cannot keep boosting a prefix.
    pub(crate) fn step(&self, mut state: Cursor, token: u32) -> (Cursor, f32) {
        if token == 0 {
            return (state, 0.0);
        }
        let mut delta = -self.credit(state);
        for &c in &self.pieces[token as usize] {
            if c == ' ' {
                if self.nodes[state.node].boundary {
                    continue;
                }
                state.shorter = self.earned(state);
                state.committed |= state.shorter > 0.0;
                if let Some(child) = self.next(state.node, ' ') {
                    state.node = child;
                } else {
                    delta += state.shorter;
                    state.node = ROOT;
                    state.shorter = 0.0;
                }
            } else if let Some(child) = self.next(state.node, c) {
                state.node = child;
            } else {
                delta += state.shorter;
                let restart = self.nodes[state.node].boundary;
                state.shorter = 0.0;
                state.node =
                    if restart { self.next(ROOT, c) } else { None }.unwrap_or(INSIDE_OTHER_WORD);
            }
        }
        (state, delta + self.credit(state))
    }

    pub(crate) fn matched(&self, state: Cursor) -> bool {
        state.committed || self.earned(state) > 0.0
    }

    pub(crate) fn finish(&self, state: Cursor) -> f32 {
        self.earned(state) - self.credit(state)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn run(phrases: &[&str], pieces: &[&str]) -> (f32, f32) {
        let strings = |v: &[&str]| v.iter().map(|s| String::from(*s)).collect::<Vec<_>>();
        let mut tokens = strings(pieces);
        tokens.insert(0, String::new());
        let trie = Bias::new(&tokens, &strings(phrases), 5.0).unwrap();
        let mut cursor = Cursor::default();
        let mut score = 0.0;
        for i in 1..tokens.len() {
            let (next, d) = trie.step(cursor, i as u32);
            assert_eq!(trie.step(next, 0).1, 0.0);
            cursor = next;
            score += d;
        }
        let final_score = score + trie.finish(cursor);
        assert_eq!(trie.matched(cursor), final_score > 0.001);
        (score, final_score)
    }

    #[test]
    fn language_bonus_requires_a_whole_utterance() {
        let pieces = ["", "▁Witcher", "▁3", "...", "▁Play"].map(String::from);
        let trie = Bias::new(&pieces, &[String::from("Witcher 3")], 6.0).unwrap();
        assert_eq!(trie.complete([1, 0, 2, 3].into_iter()), 6.0);
        for sample in [&[1][..], &[4, 1, 2], &[1, 2, 4], &[1, 2, 2]] {
            assert_eq!(trie.complete(sample.iter().copied()), 0.0);
        }
    }

    #[test]
    fn rolls_back_unfinished_and_embedded_words() {
        let (live, end) = run(&["Витчер"], &["▁в", "ит"]);
        assert!(live > 0.0);
        assert!(end.abs() < 1e-5);
        for pieces in [&["▁в", "ечер"][..], &["▁витчер", "а"], &["▁а", "витчер"]]
        {
            assert!(run(&["Витчер"], pieces).1.abs() < 1e-5);
        }
    }

    #[test]
    fn complete_titles_score_once_across_splits_and_boundaries() {
        let terms = ["Witcher 3", "Witcher", "Witcher 3"];
        for pieces in [
            &["▁W", "it", "c", "her", "▁3"][..],
            &["▁witcher", "▁3", "..."],
            &["▁the", "▁Witcher", "▁today"],
            &["▁witcher", "▁30"],
        ] {
            assert!((run(&terms, pieces).1 - 5.0).abs() < 1e-5);
        }
        assert_eq!(run(&["Witcher 3"], &["▁Witcher", "▁30"]).1, 0.0);
        assert_eq!(run(&["half-life 2"], &["▁Half", "-", "Life", "▁2"]).1, 5.0);
    }
}
