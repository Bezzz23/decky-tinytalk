mod hints;
mod lexicon;
mod pronunciation;
use std::io::{self, Read};
use tinyasr::{Files, Models, Transcription, DEFAULT_BEAM};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let lang = std::env::args().nth(1).ok_or("missing language")?;
    let allowed: &[&str] = match lang.as_str() {
        "auto" => &["en", "ru", "uk"],
        "en" | "ru" | "uk" => &[lang.as_str()],
        _ => return Err("unsupported language".into()),
    };
    let mut input = io::stdin().lock();
    let mode = std::env::args().nth(2);
    let hints = match mode.as_deref() {
        None => None,
        Some("--hints" | "--bias-only" | "--format-only") => Some(hints::Hints::read(&mut input)?),
        _ => return Err("unsupported mode".into()),
    };
    let mut bytes = Vec::new();
    input.take(32_000 * 31 + 1).read_to_end(&mut bytes)?;
    if bytes.len() % 2 != 0 || bytes.len() > 32_000 * 31 || bytes.is_empty() {
        return Err("invalid PCM".into());
    }
    let samples: Vec<_> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|p| i16::from_le_bytes(*p) as f32 / 32768.0)
        .collect();
    let dir = std::env::current_exe()?.parent().unwrap().to_owned();
    let mut models = Models::load(Files {
        asr: &std::fs::read(dir.join("en-ru-uk.tzf"))?,
        vad: &std::fs::read(dir.join("silero_vad.onnx"))?,
    })
    .map_err(|_| "invalid models")?;
    models.set_threads(2);
    let lexicon = hints.as_ref().map(hints::Hints::lexicon);
    if let (Some(h), Some(terms)) = (&hints, &lexicon) {
        if mode.as_deref() != Some("--format-only") {
            models.set_hints(&terms.phrases, h.weight(), h.search);
        }
    }
    let mut text = String::new();
    for word in Transcription::new(&models, &samples, allowed, DEFAULT_BEAM).flatten() {
        if !word.join && !text.is_empty() {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    if let Some(terms) = &lexicon {
        if mode.as_deref() != Some("--bias-only") {
            text = terms.format(&text);
        }
    }
    println!("{}", text.trim());
    Ok(())
}
