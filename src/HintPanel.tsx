import {
  ButtonItem,
  ConfirmModal,
  DialogButton,
  Dropdown,
  DropdownItem,
  PanelSection,
  PanelSectionRow,
  TextField,
  ToggleField,
} from "@decky/ui";
import { useState } from "react";
import { MAX_LENGTH, MAX_WORDS, validWord, type HintSettings } from "./hints";

type Translate = (english: string, russian: string) => string;

type WordDialogProps = {
  t: Translate;
  words: string[];
  save: (entries: string[]) => void;
  closeModal?: () => void;
};

export function WordDialog({ t, words, save, closeModal }: WordDialogProps) {
  const full = words.length >= MAX_WORDS;
  const [selected, setSelected] = useState(full ? 0 : -1);
  const [deleting, setDeleting] = useState(false);
  const split = (index: number) =>
    (words[index] ?? "").split("=").map((v) => v.trim());
  const [name, setName] = useState(split(selected)[0]);
  const [spoken, setSpoken] = useState(split(selected)[1] ?? "");
  const adding = selected === -1;
  const line = name.trim() + (spoken.trim() ? " = " + spoken.trim() : "");
  const options = words.map((w, data) => ({
    data,
    label: w.split("=")[0].trim(),
  }));
  if (!full)
    options.unshift({ data: -1, label: t("+ New word", "+ Новое слово") });
  const duplicate = words.some(
    (_, i) =>
      i !== selected && split(i)[0].toLowerCase() === name.trim().toLowerCase(),
  );
  let error = "";
  if (line.length > MAX_LENGTH)
    error = t(
      "Use up to 80 characters in total.",
      "Всего можно ввести до 80 символов.",
    );
  else if (duplicate)
    error = t(
      "Already saved. Select it above to edit.",
      "Уже добавлено. Выберите слово выше для правки.",
    );
  else if (
    name.includes("=") ||
    spoken.includes("=") ||
    !validWord(line) ||
    !name.trim()
  )
    error = t(
      "Use 3 or more letters or digits per entry. Leave out the equals sign.",
      "В каждом заполненном поле нужно от трёх букв или цифр. Знак равенства не нужен.",
    );
  function select(index: number) {
    const [title, alias] = split(index);
    setSelected(index);
    setName(title);
    setSpoken(alias ?? "");
  }
  function submit() {
    if (deleting) save(words.filter((_, i) => i !== selected));
    else if (!error)
      save(
        adding
          ? [...words, line]
          : words.map((w, i) => (i === selected ? line : w)),
      );
  }
  return (
    <ConfirmModal
      closeModal={closeModal}
      strTitle={
        deleting
          ? t("Remove this word?", "Удалить слово?")
          : t("My words", "Мои слова")
      }
      strOKButtonText={
        deleting
          ? t("Remove", "Удалить")
          : adding
            ? t("Add", "Добавить")
            : t("Save", "Сохранить")
      }
      strCancelButtonText={t("Cancel", "Отмена")}
      bOKDisabled={!deleting && Boolean(error)}
      bDestructiveWarning={deleting}
      onOK={submit}
    >
      {deleting ? (
        <div style={{ overflowWrap: "anywhere" }}>{words[selected]}</div>
      ) : (
        <>
          {words.length > 0 && (
            <div style={{ marginBottom: 14 }}>
              <Dropdown
                rgOptions={options}
                selectedOption={selected}
                onChange={(o) => select(o.data)}
                menuLabel={t("Choose a word", "Выберите слово")}
              />
            </div>
          )}
          <TextField
            label={t("Write as", "Как писать")}
            placeholder="Witcher 3"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label={t(
              "Pronunciation · optional",
              "Как произносите · необязательно",
            )}
            placeholder={t("Witcher three", "Витчер три")}
            value={spoken}
            onChange={(e) => setSpoken(e.target.value)}
          />
          <div
            role="status"
            style={{
              margin: "12px 0",
              fontSize: 15,
              lineHeight: 1.35,
              color: error && line ? "#ffc590" : "#b8c5d1",
            }}
          >
            {error && line
              ? error
              : t(
                  "Stored on this device. Choose a saved word to edit or remove it.",
                  "Хранится на устройстве. Для правки или удаления выберите слово из списка.",
                )}
          </div>
          {!adding && (
            <DialogButton onClick={() => setDeleting(true)}>
              {t("Remove word…", "Удалить слово…")}
            </DialogButton>
          )}
        </>
      )}
    </ConfirmModal>
  );
}

type Props = {
  t: Translate;
  prefs: HintSettings;
  busy: boolean;
  games: () => string[];
  change: (next: HintSettings) => void;
  edit: () => void;
};

export function HintPanel({ t, prefs, busy, games, change, edit }: Props) {
  const active = prefs.mode !== "off";
  const count = active && prefs.library ? games().length : 0;
  const gameStatus = count
    ? t(
        `Games available · ${count}. Installed and recent games come first.`,
        `Игр в списке — ${count}. Сначала установленные и недавние.`,
      )
    : t(
        "No games available. Personal words still work.",
        "Список игр недоступен. Личные слова работают.",
      );
  return (
    <PanelSection title={t("Recognition hints", "Подсказки")}>
      <PanelSectionRow>
        <DropdownItem
          label={t("Mode", "Режим")}
          disabled={busy}
          selectedOption={prefs.mode}
          rgOptions={[
            { label: t("Automatic", "Авто"), data: "auto" },
            { label: t("Always games", "Всегда игры"), data: "games" },
            { label: t("Off", "Выключено"), data: "off" },
          ]}
          description={
            prefs.mode === "auto"
              ? t(
                  "Full list in search. Only your words and the current game elsewhere.",
                  "В поиске работает весь список. В чате — ваши слова и текущая игра.",
                )
              : prefs.mode === "games"
                ? t(
                    "Treat every recording as a game search.",
                    "Для всех записей, даже если Steam не показывает поле поиска.",
                  )
                : t(
                    "Standard dictation. Your list is kept.",
                    "Обычная диктовка. Список слов сохранится.",
                  )
          }
          onChange={(o) => change({ ...prefs, mode: o.data })}
        />
      </PanelSectionRow>
      {active && (
        <>
          <PanelSectionRow>
            <ToggleField
              label={t("Steam games", "Игры Steam")}
              checked={prefs.library}
              disabled={busy}
              description={
                prefs.library
                  ? gameStatus
                  : t("Only your personal list.", "Только ваши слова.")
              }
              onChange={(v) => change({ ...prefs, library: v })}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <DropdownItem
              label={t("Strength", "Сила")}
              disabled={busy}
              selectedOption={prefs.strength}
              rgOptions={[
                { label: t("Light", "Слабая"), data: 1 },
                { label: t("Balanced", "Средняя"), data: 2 },
                { label: t("Strong", "Высокая"), data: 3 },
              ]}
              description={
                prefs.strength === 3
                  ? t(
                      "May change similar words in speech.",
                      "Может менять похожие слова в речи.",
                    )
                  : undefined
              }
              onChange={(o) => change({ ...prefs, strength: o.data })}
            />
          </PanelSectionRow>
          <PanelSectionRow>
            <ButtonItem layout="below" disabled={busy} onClick={edit}>
              {t("My words", "Мои слова")} · {prefs.words.length}/{MAX_WORDS}
            </ButtonItem>
          </PanelSectionRow>
        </>
      )}
    </PanelSection>
  );
}
