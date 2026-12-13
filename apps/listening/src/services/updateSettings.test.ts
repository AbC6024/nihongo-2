import { beforeEach, describe, expect, it } from "vitest";
import { loadSnapshot, saveSettings } from "./storage";
import { createBackup, parseBackup } from "./backup";
import { DEFAULT_SETTINGS } from "../utils/settings";

beforeEach(() => localStorage.clear());

describe("listening update settings", () => {
  it("preserves unlimited time, range, count and very slow speech after reload and backup", () => {
    const settings = { ...DEFAULT_SETTINGS, duration: "unlimited" as const,
      wordRange: "300" as const, customQuestionCount: 12, speechSpeed: 0.25 as const };
    saveSettings(settings);
    const snapshot = loadSnapshot();
    expect(snapshot.settings).toMatchObject(settings);
    const backup = parseBackup(JSON.stringify(createBackup(snapshot)));
    expect(backup.data?.settings).toMatchObject(settings);
  });

  it("falls back for invalid settings without losing history", () => {
    localStorage.setItem("niiki.settings", JSON.stringify({duration:"bad",wordRange:"bad",customQuestionCount:-2}));
    expect(loadSnapshot().settings).toMatchObject({duration:180,wordRange:"all",customQuestionCount:null});
  });
});
