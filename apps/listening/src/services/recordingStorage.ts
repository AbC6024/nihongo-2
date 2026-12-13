/**
 * 錄音資料的 IndexedDB 儲存服務。
 *
 * 使用 IndexedDB 儲存玩家自行錄製的語音 data URL（base64），避免將大量音檔
 * 直接寫入 localStorage（約 5 MB 配額）。每個題目 ID 對應一份錄音。
 *
 * 資料庫結構：
   - 資料庫名稱：niiki_recordings
   - 儲存區名稱：recordings
   - 鍵：questionId (string)
   - 值：{ questionId, dataUrl, recordedAt, durationMs }
 */

const DB_NAME = "niiki_recordings";
const DB_VERSION = 1;
const STORE_NAME = "recordings";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "questionId" });
      }
    };
  });
  return dbPromise;
}

/** 取得指定題目的錄音 data URL。找不到時回傳 null。 */
export async function getRecording(questionId: string): Promise<string | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readonly");
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(questionId);
      request.onsuccess = () => {
        resolve((request.result as { dataUrl: string } | undefined)?.dataUrl ?? null);
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

/** 儲存錄音。若題目已有錄音，會覆寫。 */
export async function saveRecording(
  questionId: string,
  dataUrl: string,
  durationMs: number,
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put({
      questionId,
      dataUrl,
      recordedAt: new Date().toISOString(),
      durationMs,
    });
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** 刪除指定題目的錄音。 */
export async function deleteRecording(questionId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(questionId);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/** 取得所有有錄音的題目 ID 陣列。 */
export async function getAllRecordedQuestionIds(): Promise<string[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAllKeys();
    request.onsuccess = () => {
      resolve(request.result as string[]);
    };
    request.onerror = () => reject(request.error);
  });
}

/** 檢查指定題目是否有錄音。 */
export async function hasRecording(questionId: string): Promise<boolean> {
  const dataUrl = await getRecording(questionId);
  return dataUrl != null && dataUrl.length > 0;
}

/** 關閉資料庫連線（供測試或關閉頁面時呼叫）。 */
export async function closeDB(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}
