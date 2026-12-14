import { localDb } from "./localDb";
import { clearActiveProfile } from "./profileRepository";
import type { BackupData } from "../types";
import type { RoutineImage } from "../types/routine";
import {
  blobToBase64,
  base64ToBlob,
  deserializeExerciseImage,
  isBackupExerciseImage,
  serializeExerciseImage
} from "../utils/backupImages";

export const BACKUP_SCHEMA_VERSION = 1;

const BACKUP_TABLE_KEYS = [
  "profiles",
  "routines",
  "routine_images",
  "exercises",
  "sets_exercise_config",
  "timed_exercise_config",
  "workout_sessions",
  "workout_set_logs",
  "workout_timed_logs"
] as const;

type BackupTableKey = (typeof BACKUP_TABLE_KEYS)[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function serializeRoutineImages(
  images: RoutineImage[]
): Promise<BackupData["routine_images"]> {
  return Promise.all(
    images.map(async ({ blob, ...image }) => ({
      ...image,
      blob_base64: await blobToBase64(blob)
    }))
  );
}

function deserializeRoutineImages(
  images: BackupData["routine_images"]
): RoutineImage[] {
  return images.map(({ blob_base64, mime_type, ...image }) => ({
    ...image,
    mime_type,
    blob: base64ToBlob(blob_base64, mime_type)
  }));
}

function hasValidRoutineImages(value: unknown): value is BackupData["routine_images"] {
  return (
    Array.isArray(value) &&
    value.every(
      (image) =>
        isRecord(image) &&
        typeof image.id === "string" &&
        typeof image.mime_type === "string" &&
        typeof image.created_at === "string" &&
        typeof image.blob_base64 === "string"
    )
  );
}

export async function exportAllData(): Promise<BackupData> {
  const routineImages = await localDb.routine_images.toArray();
  const exercises = await localDb.exercises.toArray();

  return {
    schema_version: BACKUP_SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    profiles: await localDb.profiles.toArray(),
    routines: await localDb.routines.toArray(),
    routine_images: await serializeRoutineImages(routineImages),
    exercises: await Promise.all(
      exercises.map(async ({ image_blob, ...exercise }) =>
        image_blob ? { ...exercise, image: await serializeExerciseImage(image_blob) } : exercise
      )
    ),
    sets_exercise_config: await localDb.sets_exercise_config.toArray(),
    timed_exercise_config: await localDb.timed_exercise_config.toArray(),
    workout_sessions: await localDb.workout_sessions.toArray(),
    workout_set_logs: await localDb.workout_set_logs.toArray(),
    workout_timed_logs: await localDb.workout_timed_logs.toArray()
  };
}

export function validateImportedData(data: unknown): data is BackupData {
  if (!isRecord(data)) {
    return false;
  }

  if (data.schema_version !== BACKUP_SCHEMA_VERSION) {
    return false;
  }

  if (typeof data.exported_at !== "string") {
    return false;
  }

  return BACKUP_TABLE_KEYS.every((key: BackupTableKey) => {
    if (key === "routine_images") {
      return hasValidRoutineImages(data[key]);
    }

    if (key === "exercises") {
      return Array.isArray(data.exercises) && data.exercises.every(
        (exercise) => isRecord(exercise) &&
          (exercise.image === undefined || isBackupExerciseImage(exercise.image))
      );
    }

    return Array.isArray(data[key]);
  });
}

export async function importAllDataReplacingCurrentData(data: BackupData) {
  if (!validateImportedData(data)) {
    throw new Error("El archivo de backup no tiene un formato válido.");
  }

  const routineImages = deserializeRoutineImages(data.routine_images);
  const exercises = data.exercises.map(({ image, ...exercise }) => ({
    ...exercise,
    image_blob: deserializeExerciseImage(image)
  }));

  await localDb.transaction("rw", localDb.tables, async () => {
    await Promise.all(localDb.tables.map((table) => table.clear()));

    await Promise.all([
      data.profiles.length ? localDb.profiles.bulkAdd(data.profiles) : undefined,
      data.routines.length ? localDb.routines.bulkAdd(data.routines) : undefined,
      routineImages.length ? localDb.routine_images.bulkAdd(routineImages) : undefined,
      exercises.length ? localDb.exercises.bulkAdd(exercises) : undefined,
      data.sets_exercise_config.length
        ? localDb.sets_exercise_config.bulkAdd(data.sets_exercise_config)
        : undefined,
      data.timed_exercise_config.length
        ? localDb.timed_exercise_config.bulkAdd(data.timed_exercise_config)
        : undefined,
      data.workout_sessions.length
        ? localDb.workout_sessions.bulkAdd(data.workout_sessions)
        : undefined,
      data.workout_set_logs.length
        ? localDb.workout_set_logs.bulkAdd(data.workout_set_logs)
        : undefined,
      data.workout_timed_logs.length
        ? localDb.workout_timed_logs.bulkAdd(data.workout_timed_logs)
        : undefined
    ]);
  });

  clearActiveProfile();
}

export async function clearAllData() {
  await localDb.transaction("rw", localDb.tables, async () => {
    await Promise.all(localDb.tables.map((table) => table.clear()));
  });

  clearActiveProfile();
}
