import { afterEach, describe, expect, it, vi } from "vitest";
import { Blob, File } from "node:buffer";
import {
  clearAllData,
  exportAllData,
  importAllDataReplacingCurrentData,
  validateImportedData
} from "./backupRepository";
import { localDb } from "./localDb";
import { setActiveProfile } from "./profileRepository";
import {
  createRoutine,
  exportRoutineToJson,
  getRoutineImageById,
  importRoutineFromJson,
  parseRoutineImportJson
} from "./routineRepository";
import { createProfile } from "./profileRepository";
import { createExercise, getExerciseById, getExercisesByRoutine } from "./exerciseRepository";

async function clearDb() {
  await localDb.transaction("rw", localDb.tables, async () => {
    await Promise.all(localDb.tables.map((table) => table.clear()));
  });
  localStorage.clear();
}

afterEach(async () => {
  vi.unstubAllGlobals();
  await clearDb();
});

describe("backupRepository", () => {
  it("exporta todos los datos con metadata y blobs serializados", async () => {
    const profile = await createProfile({ name: "Eze" });
    const image = new File(["portada"], "portada.png", {
      type: "image/png"
    }) as unknown as globalThis.File;
    const routine = await createRoutine(profile.id, {
      title: "Fuerza",
      description: "Base",
      coverImage: image
    });

    const backup = await exportAllData();

    expect(backup.schema_version).toBe(1);
    expect(new Date(backup.exported_at).toString()).not.toBe("Invalid Date");
    expect(backup.profiles).toEqual([profile]);
    expect(backup.routines).toEqual([routine]);
    expect(backup.routine_images).toHaveLength(1);
    expect(backup.routine_images[0]).toMatchObject({
      id: routine.cover_image_blob_id,
      mime_type: "image/png"
    });
    expect(backup.routine_images[0].blob_base64).toBeTruthy();
  });

  it("importa un backup reemplazando todos los datos actuales", async () => {
    const originalProfile = await createProfile({ name: "Eze" });
    const image = new File(["portada"], "portada.png", {
      type: "image/png"
    }) as unknown as globalThis.File;
    const originalRoutine = await createRoutine(originalProfile.id, {
      title: "Fuerza",
      description: "",
      coverImage: image
    });
    const backup = await exportAllData();

    await clearDb();
    await createProfile({ name: "Vicky" });
    setActiveProfile(originalProfile.id);

    await importAllDataReplacingCurrentData(backup);

    await expect(localDb.profiles.toArray()).resolves.toEqual([originalProfile]);
    await expect(localDb.routines.toArray()).resolves.toEqual([originalRoutine]);
    expect(localStorage.getItem("gymapp.active_profile_id")).toBeNull();

    const restoredImage = await getRoutineImageById(
      originalRoutine.cover_image_blob_id ?? ""
    );
    expect(restoredImage?.mime_type).toBe("image/png");
    expect(restoredImage?.blob).toBeTruthy();
  });

  it("valida la estructura básica antes de importar", () => {
    expect(validateImportedData({ schema_version: 1 })).toBe(false);
    expect(
      validateImportedData({
        schema_version: 2,
        exported_at: new Date().toISOString(),
        profiles: [],
        routines: [],
        routine_images: [],
        exercises: [],
        sets_exercise_config: [],
        timed_exercise_config: [],
        workout_sessions: [],
        workout_set_logs: [],
        workout_timed_logs: []
      })
    ).toBe(false);
    expect(
      validateImportedData({
        schema_version: 1,
        exported_at: new Date().toISOString(),
        profiles: [],
        routines: [],
        routine_images: [],
        exercises: [],
        sets_exercise_config: [],
        timed_exercise_config: [],
        workout_sessions: [],
        workout_set_logs: [],
        workout_timed_logs: []
      })
    ).toBe(true);
  });

  it("restaura imágenes de ejercicios desde el backup y el JSON de rutina", async () => {
    // fake-indexeddb clona blobs con structuredClone de Node.
    vi.stubGlobal("Blob", Blob);
    const profile = await createProfile({ name: "Eze" });
    const routine = await createRoutine(profile.id, { title: "Fuerza", description: "" });
    const exercise = await createExercise({
      routine_id: routine.id,
      profile_id: profile.id,
      name: "Press banca",
      short_description: "",
      full_description: "",
      category: "strength",
      type: "sets",
      sets_config: { sets: 3, reps: 10, base_weight: 50 },
      image: new File(["imagen"], "ejercicio.png", { type: "image/png" }) as unknown as globalThis.File
    });

    const backup = JSON.parse(JSON.stringify(await exportAllData()));
    expect(backup.exercises[0].image.blob_base64).toBe(btoa("imagen"));
    const routineJson = JSON.stringify(await exportRoutineToJson(routine.id));
    const image = { type: "image/png", size: 6 };

    await importAllDataReplacingCurrentData(backup);
    await expect(getExerciseById(exercise.id)).resolves.toMatchObject({ image_blob: image });

    for (const json of [routineJson, JSON.stringify(backup)]) {
      const imported = await importRoutineFromJson(profile.id, parseRoutineImportJson(json));
      await expect(getExercisesByRoutine(imported.id)).resolves.toMatchObject([{ image_blob: image }]);
    }
  });

  it("limpia todas las tablas y el perfil activo", async () => {
    const profile = await createProfile({ name: "Eze" });
    setActiveProfile(profile.id);
    await createRoutine(profile.id, { title: "Fuerza", description: "" });

    await clearAllData();

    await expect(localDb.profiles.toArray()).resolves.toEqual([]);
    await expect(localDb.routines.toArray()).resolves.toEqual([]);
    expect(localStorage.getItem("gymapp.active_profile_id")).toBeNull();
  });
});
