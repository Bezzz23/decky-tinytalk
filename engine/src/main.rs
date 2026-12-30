use std::io::{self, Read};
use tinyasr::{Files, Models, Transcription, DEFAULT_BEAM};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let lang = std::env::args().nth(1).ok_or("missing language")?;
    let allowed: &[&str] = match lang.as_str() {
        "auto" => &["en", "ru", "uk"],
        "en" | "ru" | "uk" => &[lang.as_str()],
        _ => return Err("unsupported language".into()),
    };
    let mut bytes = Vec::new();
    io::stdin().take(32_000 * 31 + 1).read_to_end(&mut bytes)?;
    if bytes.len() % 2 != 0 || bytes.len() > 32_000 * 31 || bytes.is_empty() {
        return Err("invalid PCM".into());
    }
    let samples: Vec<_> = bytes
        .chunks_exact(2)
        .map(|p| i16::from_le_bytes([p[0], p[1]]) as f32 / 32768.0)
        .collect();
    let dir = std::env::current_exe()?.parent().unwrap().to_owned();
    let mut models = Models::load(Files {
        asr: &std::fs::read(dir.join("en-ru-uk.tzf"))?,
        vad: &std::fs::read(dir.join("silero_vad.onnx"))?,
    })
    .map_err(|_| "invalid models")?;
    models.set_threads(2);
    let mut text = String::new();
    for word in Transcription::new(&models, &samples, allowed, DEFAULT_BEAM).flatten() {
        if !word.join && !text.is_empty() {
            text.push(' ');
        }
        text.push_str(&word.text);
    }
    println!("{}", text.trim());
    Ok(())
}
