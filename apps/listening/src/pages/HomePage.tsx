import { useMemo, useState } from "react";
import { useAppStore } from "../store/AppStore";
import type { GameDuration, InputMethod } from "../types/game";
import { DURATION_VALUES, INPUT_METHOD_VALUES } from "../utils/settings";
import { filterWordsByRange } from "../utils/randomQuestion";
import { SpeechNotice } from "../components/AudioButton";
import { Avatar } from "../components/Avatar";
import { useI18n, LOCALE_INPUT_METHOD, LOCALE_DURATION, BRAND_TITLE } from "../i18n";

interface Props {
  onStartWord: () => void;
  onStartReview: () => void;
  onOpenMistakes: () => void;
  onOpenProfile: () => void;
}

export function HomePage({
  onStartWord,
  onStartReview,
  onOpenMistakes,
  onOpenProfile,
}: Props) {
  const { settings, updateSettings, mistakes, profile, allWords } = useAppStore();
  const { t, locale } = useI18n();
  const [showFilters, setShowFilters] = useState(false);

  // 題庫範圍：依 settings.wordRange 篩選題庫（前100/前300/前500/全部）
  const wordPool = useMemo(() => {
    return filterWordsByRange(allWords, settings.wordRange);
  }, [allWords, settings.wordRange]);

  const mistakeCount = Object.keys(mistakes).length;

  const inputLabels = LOCALE_INPUT_METHOD[locale];
  const durationLabel = LOCALE_DURATION[locale];

  const hasAnyWords = wordPool.length > 0;
  const wordCountLimit =
    settings.customQuestionCount != null
      ? Math.min(settings.customQuestionCount, wordPool.length)
      : wordPool.length;

  return (
    <div>
      {/* 個人檔案入口：固定在主畫面左上角 */}
      <button type="button" className="profile-entry" onClick={onOpenProfile}>
        <Avatar profile={profile} size={44} />
        <span className="profile-entry__text">
          <span className="profile-entry__name">{profile.nickname}</span>
          <span className="profile-entry__hint">{t("profileEntryHint")}</span>
        </span>
        <span className="profile-entry__caret" aria-hidden="true">
          ›
        </span>
      </button>

      <header className="hero">
        <p className="hero__title">{BRAND_TITLE}</p>
        <p className="hero__sub">{t("tagline")}</p>
      </header>

      <div className="mode-grid">
        <button
          type="button"
          className="mode-card"
          onClick={onStartWord}
          disabled={!hasAnyWords}
        >
          <span className="mode-card__title">{t("modeWord")}</span>
          <span className="mode-card__desc">{t("modeWordDesc")}</span>
        </button>
        <button
          type="button"
          className="mode-card"
          onClick={onStartReview}
          disabled={mistakeCount === 0}
        >
          <span className="mode-card__title">{t("modeReview")}</span>
          <span className="mode-card__desc">{t("modeReviewDesc", { n: mistakeCount })}</span>
        </button>
        <button type="button" className="mode-card" onClick={onOpenMistakes}>
          <span className="mode-card__title">{t("modeMistakes")}</span>
          <span className="mode-card__desc">{t("modeMistakesDesc", { n: mistakeCount })}</span>
        </button>
      </div>

      <section className="panel">
        <h2 className="panel__title">{t("practiceSettings")}</h2>

        {/* 時間設定：可展開/收合 */}
        <div className="field">
          <div className="field__row" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="field__label">{t("labelDuration")}</span>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => setShowFilters((prev) => !prev)}
              aria-expanded={showFilters}
            >
              {showFilters ? t("collapseFilters") : t("expandFilters")}
            </button>
          </div>
          {showFilters ? (
            <div className="chip-set" style={{ marginTop: 8 }}>
              {DURATION_VALUES.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="chip"
                  style={{
                    background:
                      settings.duration === value ? "var(--accent)" : "var(--surface)",
                    color:
                      settings.duration === value ? "#fff" : "var(--ink-soft)",
                    borderColor:
                      settings.duration === value ? "var(--accent)" : "var(--line)",
                  }}
                  aria-pressed={settings.duration === value}
                  onClick={() => updateSettings({ duration: value as GameDuration })}
                >
                  {durationLabel((value as number) / 60)}
                </button>
              ))}
              {/* 不限時間選項 */}
              <button
                type="button"
                className="chip"
                style={{
                  background:
                    settings.duration === "unlimited"
                      ? "var(--accent)"
                      : "var(--surface)",
                  color:
                    settings.duration === "unlimited" ? "#fff" : "var(--ink-soft)",
                  borderColor:
                    settings.duration === "unlimited"
                      ? "var(--accent)"
                      : "var(--line)",
                }}
                aria-pressed={settings.duration === "unlimited"}
                onClick={() => updateSettings({ duration: "unlimited" as GameDuration })}
              >
                {t("durationUnlimited")}
              </button>
            </div>
          ) : null}
        </div>

        <div className="field">
          <span className="field__label">{t("labelInputMethod")}</span>
          <div className="segmented" role="group" aria-label={t("labelInputMethod")}>
            {INPUT_METHOD_VALUES.map((method: InputMethod) => (
              <button
                key={method}
                type="button"
                className="segmented__item"
                aria-pressed={settings.inputMethod === method}
                onClick={() => updateSettings({ inputMethod: method })}
              >
                {inputLabels[method]}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field__label">{t("wordRangeLabel")}</span>
          <div className="chip-set" role="group" aria-label={t("wordRangeLabel")}>
            {(["100", "300", "500", "all"] as const).map(range => (
              <button key={range} type="button" className="chip"
                aria-pressed={settings.wordRange === range}
                onClick={() => updateSettings({ wordRange: range })}>
                {range === "all" ? t("wordRangeAll") : t("wordRangeFirst", { n: range })}
              </button>
            ))}
          </div>
        </div>
        {/* 題數設定 */}
        <div className="field">
          <span className="field__label">{t("labelQuestionCount")}</span>
          <div className="field__input-row" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              type="number"
              min="1"
              max={wordPool.length}
              value={wordCountLimit}
              onChange={(event) => {
                const val = Number(event.target.value);
                if (Number.isNaN(val) || val < 1) return;
                updateSettings({ customQuestionCount: Math.min(Math.floor(val), wordPool.length) });
              }}
            />
            <span className="note">
              {t("questionCountHint", { max: wordPool.length })}
            </span>
          </div>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn--primary"
            onClick={onStartWord}
            disabled={!hasAnyWords}
            style={{ flex: 1 }}
          >
            {t("startWordMode")}
          </button>
        </div>
        {!hasAnyWords ? (
          <p className="note" style={{ marginTop: 8 }}>
            {t("noWordsInFilter")}
          </p>
        ) : null}
        <div style={{ marginTop: 12 }}>
          <SpeechNotice />
        </div>
      </section>
    </div>
  );
}
