export type Difficulty = "N5" | "N4" | "N3" | "N2" | "N1";

export type ScriptType = "hiragana" | "katakana" | "mixed";

export type AnswerType = "word" | "phrase" | "slang" | "idiom";

export type AccentType = "atamadaka" | "nakadaka" | "odaka" | "heiban" | "unknown";

export type ImageMode = "local" | "remote" | "disabled";

export interface WordQuestion {
  id: string;
  japanese: string;
  kana: string;
  romaji: string;
  meaning: string;
  /** 難度（N5～N1）。《みんなの日本語》題庫未提供，留為 undefined。 */
  difficulty?: Difficulty;
  script: ScriptType;
  category: string;
  partOfSpeech?: string;
  acceptedAnswers?: string[];
  /** 額外可接受的漢字表記（例如「しずかな」可接受「静かな》）。 */
  kanjiAnswers?: string[];
  example?: string;
  audio?: string | null;
  image?: string | null;
  imageKeyword?: string;
  imageSource?: string;
  imageLicenseNote?: string;
  accentType?: AccentType;
  accentPattern?: string | number[] | null;
  accentSource?: string | null;
  accentVerified?: boolean;
  audioSource?: string | null;
  audioVerified?: boolean;
  /**
   * 單題 TTS 語速覆寫（0.1～10）。
   * 設定後會優先於「短單字慢速」規則；不影響真人／外部音檔。
   */
  speechRate?: number;
  source?: string;
  /** 玩家自行錄製的語音 data URL（base64）。若有，優先於 TTS 播放。 */
  playerAudio?: string | null;
}

export interface SentenceQuestion {
  id: string;
  sentence: string;
  displaySentence: string;
  answer: string;
  kana?: string;
  romaji?: string;
  /** 完整句子的假名讀音（用於 TTS 語音播放，避免漢字多音字讀錯）。 */
  fullSentenceKana?: string;
  /** 額外可接受的漢字表記。 */
  kanjiAnswers?: string[];
  acceptedAnswers?: string[];
  meaning?: string;
  difficulty: Difficulty;
  category: string;
  answerType: AnswerType;
  audio?: string | null;
  image?: string | null;
  accentVerified?: boolean;
  source?: string;
  /** 玩家自行錄製的語音 data URL（base64）。若有，優先於 TTS 播放。 */
  playerAudio?: string | null;
}

export type Question = WordQuestion | SentenceQuestion;

export function isSentenceQuestion(question: Question): question is SentenceQuestion {
  return "displaySentence" in question;
}