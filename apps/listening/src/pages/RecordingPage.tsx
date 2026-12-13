/**
 * 錄音管理頁面。
 *
 * 玩家可以在此：
 * 1. 瀏覽全部題庫題目（支援搜尋、依課次篩選、依錄音狀態篩選）
 * 2. 為每個題目錄製語音（使用瀏覽器 MediaRecorder API）
 * 3. 播放已錄製的語音
 * 4. 重新錄製或刪除錄音
 *
 * 錄音資料儲存在 IndexedDB（src/services/recordingStorage.ts），與題目 ID 綁定。
 * 遊戲播放語音時，會優先使用玩家錄音；若無錄音則退回 AI 語音。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  MINNA_WORDS,
  MINNA_LESSONS,
} from "../data/minnaBankLoaded";
import {
  getRecording,
  saveRecording,
  deleteRecording,
  getAllRecordedQuestionIds,
} from "../services/recordingStorage";
import { useI18n } from "../i18n";

interface Props {
  onBack: () => void;
}

export function RecordingPage({ onBack }: Props) {
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedLesson, setSelectedLesson] = useState<number | null>(null);
  const [recordingStatusFilter, setRecordingStatusFilter] = useState<
    "all" | "recorded" | "unrecorded"
  >("all");
  const [isRecordingId, setIsRecordingId] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewRef = useRef<HTMLAudioElement | null>(null);
  const mountedRef = useRef(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 讀取所有已錄音題目 ID
  const [recordedQuestionIds, setRecordedQuestionIds] = useState<Set<string>>(
    new Set()
  );

  useEffect(() => {
    mountedRef.current = true;
    const loadRecorded = async () => {
      try {
        const ids = await getAllRecordedQuestionIds();
        if (mountedRef.current) setRecordedQuestionIds(new Set(ids));
      } catch { /* Storage can be unavailable in private browsing. */ }
    };
    void loadRecorded();
    return () => {
      mountedRef.current = false;
      const recorder = mediaRecorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
      }
      streamRef.current?.getTracks().forEach(track => track.stop());
      previewRef.current?.pause();
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, []);

  // 篩選後的題目列表
  const filteredQuestions = useMemo(() => {
    return MINNA_WORDS.filter((q) => {
      // 搜尋：日文或假名包含關鍵字
      if (searchQuery.trim()) {
        const query = searchQuery.trim();
        if (!q.japanese.includes(query) && !q.kana.includes(query)) {
          return false;
        }
      }
      // 課次篩選
      if (selectedLesson !== null) {
        const match = q.category.match(/^第(\d+)課$/);
        const lessonNum = match ? Number(match[1]) : null;
        if (lessonNum !== selectedLesson) return false;
      }
      // 錄音狀態篩選
      if (recordingStatusFilter === "recorded") {
        if (!recordedQuestionIds.has(q.id)) return false;
      } else if (recordingStatusFilter === "unrecorded") {
        if (recordedQuestionIds.has(q.id)) return false;
      }
      return true;
    });
  }, [searchQuery, selectedLesson, recordingStatusFilter, recordedQuestionIds]);

  // 錄音功能：開始錄製
  const startRecording = async (questionId: string) => {
    if (mediaRecorderRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });
      if (!mountedRef.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"]
        .find(type => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const startedAt = Date.now();
      const chunks: Blob[] = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecordingId(null);
        if (recordingTimerRef.current) {
          clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setRecordingTime(0);

        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          if (!blob.size) return;
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
          await saveRecording(questionId, dataUrl, Date.now() - startedAt);
          if (mountedRef.current) setRecordedQuestionIds((prev) => new Set([...prev, questionId]));
        } catch {
          if (mountedRef.current) alert(t("storageWarning"));
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecordingId(questionId);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime((t) => t + 1);
      }, 1000);
    } catch (err) {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      console.error("錄音失敗:", err);
      alert(t("recordingPermissionDenied"));
    }
  };

  // 錄音功能：停止錄製
  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    mediaRecorderRef.current = null;
    setIsRecordingId(null);
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    setRecordingTime(0);
  };

  // 播放錄音
  const playRecording = async (questionId: string) => {
    const dataUrl = await getRecording(questionId);
    if (!dataUrl) return;
    try {
      previewRef.current?.pause();
      const audio = new Audio(dataUrl);
      previewRef.current = audio;
      await audio.play();
    } catch {
      // 播放失敗靜默處理
    }
  };

  // 刪除錄音
  const deleteRecordingFn = async (questionId: string) => {
    await deleteRecording(questionId);
    setRecordedQuestionIds((prev) => {
      const next = new Set(prev);
      next.delete(questionId);
      return next;
    });
  };

  const isRecordingCurrent = (questionId: string) =>
    isRecordingId === questionId;

  // 語音錄音狀態選項
  const recordingStatusOptions: { value: "all" | "recorded" | "unrecorded"; label: string }[] = [
    { value: "all", label: t("filterStatusAll") },
    { value: "recorded", label: t("filterStatusRecorded") },
    { value: "unrecorded", label: t("filterStatusUnrecorded") },
  ];

  return (
    <div>
      <header className="hero">
        <button type="button" className="profile-entry" onClick={onBack}>
          <span className="profile-entry__caret" aria-hidden="true">
            ‹
          </span>
          <span className="profile-entry__text">
            <span className="profile-entry__name">{t("back")}</span>
          </span>
        </button>
        <h1 className="hero__title">{t("recordingTitle")}</h1>
        <p className="hero__sub">{t("recordingSubtitle")}</p>
      </header>

      {/* 搜尋與篩選 */}
      <section className="panel">
        <h2 className="panel__title">{t("recordingSearchFilter")}</h2>

        <div className="field">
          <span className="field__label">{t("searchPlaceholder")}</span>
          <input
            type="text"
            placeholder={t("searchPlaceholder")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="field">
          <span className="field__label">{t("filterLesson")}</span>
          <div className="chip-set">
            <button
              type="button"
              className="chip"
              style={{
                background:
                  selectedLesson === null
                    ? "var(--accent)"
                    : "var(--surface)",
                color:
                  selectedLesson === null ? "#fff" : "var(--ink-soft)",
                borderColor:
                  selectedLesson === null
                    ? "var(--accent)"
                    : "var(--line)",
              }}
              aria-pressed={selectedLesson === null}
              onClick={() => setSelectedLesson(null)}
            >
              {t("allLessons")}
            </button>
            {MINNA_LESSONS.map((lesson) => {
              const active = selectedLesson === lesson.number;
              return (
                <button
                  key={lesson.number}
                  type="button"
                  className="chip"
                  style={{
                    background: active ? "var(--accent)" : "var(--surface)",
                    color: active ? "#fff" : "var(--ink-soft)",
                    borderColor: active ? "var(--accent)" : "var(--line)",
                  }}
                  aria-pressed={active}
                  onClick={() => setSelectedLesson(lesson.number)}
                >
                  {lesson.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <span className="field__label">{t("filterRecordingStatus")}</span>
          <div className="chip-set">
            {recordingStatusOptions.map((opt) => {
              const active = recordingStatusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className="chip"
                  style={{
                    background: active ? "var(--accent)" : "var(--surface)",
                    color: active ? "#fff" : "var(--ink-soft)",
                    borderColor:
                      active ? "var(--accent)" : "var(--line)",
                  }}
                  aria-pressed={active}
                  onClick={() => setRecordingStatusFilter(opt.value)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 題目列表 */}
      <section className="panel">
        <h2 className="panel__title">
          {t("recordingListTitle", {
            count: filteredQuestions.length,
            total: MINNA_WORDS.length,
          })}
        </h2>

        {filteredQuestions.length === 0 ? (
          <div className="empty">
            <p className="empty__title">{t("recordingEmptyTitle")}</p>
            <p>{t("recordingEmptyDesc")}</p>
          </div>
        ) : (
          <div className="mistake-list">
            {filteredQuestions.map((q) => {
              const hasRecording = recordedQuestionIds.has(q.id);
              const isRecordingNow = isRecordingCurrent(q.id);
              return (
                <div
                  key={q.id}
                  className="recording-item"
                  style={{
                    borderLeft:
                      hasRecording
                        ? "4px solid var(--accent)"
                        : "4px solid var(--line)",
                  }}
                >
                  <div className="recording-item__info">
                    <div className="recording-item__japanese">
                      {q.japanese}
                    </div>
                    <div className="recording-item__meta">
                      <span>{q.kana}</span>
                      <span>・</span>
                      <span>{q.category}</span>
                    </div>
                  </div>
                  <div className="recording-item__actions">
                    {isRecordingNow ? (
                      <div className="recording-indicator">
                        <span className="recording-dot" />
                        <span>{t("recordingStatusRecording")}</span>
                        <span className="recording-time">
                          {String(Math.floor(recordingTime / 60)).padStart(
                            2,
                            "0"
                          )}:{String(recordingTime % 60).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          className="btn btn--sm btn--danger"
                          onClick={stopRecording}
                        >
                          {t("recordingStop")}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => startRecording(q.id)}
                          disabled={isRecordingId !== null}
                        >
                          {hasRecording
                            ? t("recordingReRecord")
                            : t("recordingRecord")}
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          onClick={() => playRecording(q.id)}
                          disabled={!hasRecording}
                        >
                          {t("playback")}
                        </button>
                        {hasRecording && (
                          <button
                            type="button"
                            className="btn btn--sm btn--danger"
                            onClick={() => deleteRecordingFn(q.id)}
                          >
                            {t("delete")}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
