//! Approximate Russian readings for English game titles. These are possible
//! spellings of a supplied title, never a global find-and-replace list.
//! Explicit user pronunciations can cover names that spelling can't predict.

pub fn numbers(word: &str) -> Option<(&'static str, &'static str, &'static str)> {
    Some(match word {
        "1" | "i" => ("1", "один", "one"),
        "2" | "ii" => ("2", "два", "two"),
        "3" | "iii" => ("3", "три", "three"),
        "4" | "iv" => ("4", "четыре", "four"),
        "5" | "v" => ("5", "пять", "five"),
        "6" | "vi" => ("6", "шесть", "six"),
        "7" | "vii" => ("7", "семь", "seven"),
        "8" | "viii" => ("8", "восемь", "eight"),
        "9" | "ix" => ("9", "девять", "nine"),
        "10" | "x" => ("10", "десять", "ten"),
        "11" | "xi" => ("11", "одиннадцать", "eleven"),
        "12" | "xii" => ("12", "двенадцать", "twelve"),
        _ => return None,
    })
}

pub fn russian(word: &str) -> String {
    // Common irregular readings. Keep these at the word level so they can be
    // reused across series, subtitles and personal entries.
    let known = match word {
        "age" => "эйдж",
        "air" => "эйр",
        "and" => "энд",
        "auto" => "авто",
        "battle" => "батл",
        "baldurs" => "балдурс",
        "black" => "блэк",
        "blood" => "блад",
        "borderlands" => "бордерлендс",
        "call" => "кол",
        "cells" => "селс",
        "cities" => "ситис",
        "city" => "сити",
        "control" => "контрол",
        "counter" => "каунтер",
        "cyberpunk" => "киберпанк",
        "days" => "дэйз",
        "dead" => "дэд",
        "death" => "дэт",
        "devil" => "девил",
        "die" => "дай",
        "doom" => "дум",
        "dragon" => "драгон",
        "duty" => "дьюти",
        "dying" => "даинг",
        "elysium" => "элизиум",
        "evil" => "ивл",
        "fall" => "фол",
        "fallout" => "фоллаут",
        "fantasy" => "фэнтези",
        "final" => "файнал",
        "fire" => "файр",
        "five" => "файв",
        "for" => "фор",
        "frame" => "фрейм",
        "game" => "гейм",
        "games" => "геймс",
        "gate" => "гейт",
        "gears" => "гирс",
        "ghost" => "гоуст",
        "god" => "год",
        "hades" => "хейдес",
        "half" => "халф",
        "heart" => "харт",
        "hitman" => "хитман",
        "hogwarts" => "хогвартс",
        "hollow" => "холлоу",
        "hunt" => "хант",
        "knight" => "найт",
        "knights" => "найтс",
        "last" => "ласт",
        "league" => "лиг",
        "left" => "лефт",
        "legacy" => "легаси",
        "life" => "лайф",
        "light" => "лайт",
        "like" => "лайк",
        "lost" => "лост",
        "love" => "лав",
        "man" => "мэн",
        "mans" => "мэнс",
        "minecraft" => "майнкрафт",
        "modern" => "модерн",
        "new" => "нью",
        "night" => "найт",
        "no" => "ноу",
        "of" => "оф",
        "one" => "ван",
        "out" => "аут",
        "path" => "пас",
        "payday" => "пэйдэй",
        "player" => "плеер",
        "red" => "ред",
        "redemption" => "редемпшн",
        "resident" => "резидент",
        "rise" => "райз",
        "rocket" => "рокет",
        "sea" => "си",
        "shadow" => "шэдоу",
        "sky" => "скай",
        "skyrim" => "скайрим",
        "souls" => "соулс",
        "space" => "спейс",
        "stardew" => "стардью",
        "starfield" => "старфилд",
        "steam" => "стим",
        "street" => "стрит",
        "strike" => "страйк",
        "super" => "супер",
        "terraria" => "террария",
        "the" => "зе",
        "theft" => "тефт",
        "time" => "тайм",
        "to" => "ту",
        "tomb" => "томб",
        "two" => "ту",
        "us" => "ас",
        "valley" => "вэлли",
        "war" => "вар",
        "warframe" => "варфрейм",
        "wars" => "варс",
        "wild" => "вайлд",
        "world" => "ворлд",
        "worlds" => "ворлдс",
        _ => return approximate(word),
    };
    known.to_string()
}

fn approximate(mut s: &str) -> String {
    if !s.is_ascii() {
        return s.to_string();
    }
    let mut result = String::new();
    while !s.is_empty() {
        let (size, replacement) = match s {
            _ if s.starts_with("tch") => (3, "тч"),
            _ if s.starts_with("sh") => (2, "ш"),
            _ if s.starts_with("ch") => (2, "ч"),
            _ if s.starts_with("th") => (2, "т"),
            _ if s.starts_with("ph") => (2, "ф"),
            _ if s.starts_with("ck") => (2, "к"),
            _ if s.starts_with("ee") || s.starts_with("ea") => (2, "и"),
            _ if s.starts_with("oo") => (2, "у"),
            _ if s.starts_with("ow") => (2, "оу"),
            _ if s.starts_with("ou") => (2, "ау"),
            _ if s.starts_with("ay") => (2, "эй"),
            _ if s.starts_with("qu") => (2, "кв"),
            _ if s.starts_with('e') && result.is_empty() => (1, "э"),
            _ => {
                let b = s.as_bytes()[0];
                if b.is_ascii_lowercase() {
                    let letters = [
                        "а", "б", "к", "д", "е", "ф", "г", "х", "и", "дж", "к", "л", "м", "н", "о",
                        "п", "к", "р", "с", "т", "у", "в", "в", "кс", "и", "з",
                    ];
                    (1, letters[(b - b'a') as usize])
                } else {
                    (1, &s[..1])
                }
            }
        };
        result.push_str(replacement);
        s = &s[size..];
    }
    result
}
