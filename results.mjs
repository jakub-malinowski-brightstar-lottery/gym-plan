import { dateKey, parseDate, dayIndex } from "./tracker.mjs";

export const RESULTS_KEY = "gym-plan.results.v1";
export const plans = {
    j: { resultsKey: RESULTS_KEY, trainingDays: [0, 1, 2, 3, 4, 5] },
    k: { resultsKey: "gym-plan.k.results.v1", trainingDays: [1, 3], assistedExercise: "pull-up" }
};
export const exercises = [
    { id: "walk-run", name: "Run–Walk Intervals", kind: "text" },
    { id: "face-pull", name: "Face Pull", kind: "strength" },
    { id: "tibialis-raise", name: "Tibialis Raise", kind: "strength" },
    { id: "plank", name: "Plank", kind: "timed" },
    { id: "light-squat", name: "Lekki Przysiad", kind: "strength" },
    { id: "bench-press", name: "Bench Press 80%", alternateName: "Bench Press", kind: "strength" },
    { id: "row", name: "Barbell Row", alternateName: "Wiosłowanie", kind: "strength" },
    { id: "dips", name: "Dips", kind: "strength" },
    { id: "wall-sit", name: "Wall Sit", kind: "timed" },
    { id: "curl", name: "Biceps Curl", kind: "strength" },
    { id: "triceps-extension", name: "Triceps Extension", kind: "strength" },
    { id: "rdl", name: "RDL", kind: "strength" },
    { id: "ohp", name: "OHP", kind: "strength" },
    { id: "pull-up", name: "Pull-Up", alternateName: "Podciąganie", kind: "strength" },
    { id: "standing-calf-raise", name: "Standing Calf Raise", kind: "strength" },
    { id: "ab-wheel", name: "Ab Wheel Rollout", kind: "strength" },
    { id: "squat", name: "Squat", alternateName: "Przysiad", kind: "strength" },
    { id: "incline-bench-db", name: "Incline Bench DB", kind: "strength" },
    { id: "bench-press-70", name: "Bench Press 70%", kind: "strength" },
    { id: "crunch", name: "Krótkie brzuszki", kind: "strength" },
    { id: "dumbbell-fly", name: "Rozpiętki hantlami na płaskiej ławce", kind: "strength" }
];

export function exerciseForTitle(title) {
    const name = title.split(" - ")[0];
    const exercise = exercises.find(entry => entry.name === name || entry.alternateName === name);
    if (!exercise) throw new Error(`Brak definicji wyniku dla ćwiczenia: ${name}`);
    return exercise;
}

export function emptyResult(id) {
    const exercise = exercises.find(item => item.id === id);
    if (!exercise) throw new Error("Nieznane ćwiczenie.");
    if (exercise.kind === "text") return { text: "" };
    if (exercise.kind === "timed") return { sets: null, seconds: null };
    return { sets: null, reps: null, weight: null };
}

function validateResult(id, result, plan) {
    const template = emptyResult(id);
    if (!result || typeof result !== "object" || Array.isArray(result) ||
        Object.keys(result).length !== Object.keys(template).length ||
        Object.keys(template).some(field => !Object.hasOwn(result, field))) {
        throw new Error("Nieprawidłowe pola wyniku ćwiczenia.");
    }
    const validated = {};
    for (const field of Object.keys(template)) {
        const value = result[field];
        if (field === "text") {
            if (typeof value !== "string" || value.length > 2000) {
                throw new Error("Opis wyniku musi być tekstem do 2000 znaków.");
            }
            validated[field] = value.trim();
        } else {
            if (value !== null && (typeof value !== "number" || !Number.isFinite(value) ||
                (field === "weight" ? value < 0 && id !== plan.assistedExercise : value <= 0) ||
                (["sets", "reps"].includes(field) && !Number.isInteger(value)))) {
                throw new Error("Nieprawidłowa wartość wyniku. Serie i powtórzenia muszą być dodatnimi liczbami całkowitymi, czas dodatni, a ujemny ciężar jest dozwolony tylko przy asyście.");
            }
            validated[field] = value;
        }
    }
    return validated;
}

function hasResult(result) {
    return Object.values(result).some(value => value !== null && value !== "");
}

export function validateResults(data, plan = plans.j) {
    if (!data || typeof data !== "object" || Array.isArray(data) || data.version !== 1 ||
        !data.entries || typeof data.entries !== "object" || Array.isArray(data.entries)) {
        throw new Error("Nieprawidłowy format zapisanych wyników (wersja 1).");
    }
    const entries = Object.create(null);
    for (const [key, day] of Object.entries(data.entries)) {
        if (!plan.trainingDays.includes(dayIndex(parseDate(key))) || !day || typeof day !== "object" || Array.isArray(day)) {
            throw new Error("Nieprawidłowy dzień w wynikach ćwiczeń.");
        }
        const results = Object.create(null);
        for (const [id, result] of Object.entries(day)) {
            const validated = validateResult(id, result, plan);
            if (hasResult(validated)) results[id] = validated;
        }
        if (Object.keys(results).length) entries[key] = results;
    }
    return { version: 1, entries };
}

export function setExerciseResult(data, key, id, result, today = new Date(), plan = plans.j) {
    if (key > dateKey(today) || !plan.trainingDays.includes(dayIndex(parseDate(key)))) {
        throw new Error("Możesz zapisać tylko dzisiejszy lub wcześniejszy dzień treningowy tego planu.");
    }
    const validated = validateResult(id, result, plan);
    const entries = { ...data.entries };
    const day = { ...entries[key] };
    if (hasResult(validated)) day[id] = validated;
    else delete day[id];
    if (Object.keys(day).length) entries[key] = day;
    else delete entries[key];
    return validateResults({ version: 1, entries }, plan);
}

export function previousResult(data, key, id) {
    const dates = Object.keys(data.entries).filter(date => date < key && Object.hasOwn(data.entries[date], id));
    dates.sort();
    const date = dates.at(-1);
    return date ? { date, result: data.entries[date][id] } : null;
}

export function latestResult(data, key, id) {
    const result = data.entries[key]?.[id];
    return result ? { date: key, result } : previousResult(data, key, id);
}
