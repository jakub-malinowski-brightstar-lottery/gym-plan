import { dateKey, parseDate, dayIndex } from "./tracker.mjs";
import { plans, exercises, emptyResult, validateResults, setExerciseResult, previousResult, latestResult } from "./results.mjs?v=20261208-1";

const $ = id => document.getElementById(id);
const profile = plans[document.body.dataset.plan];
const planRows = [...document.querySelectorAll("#plan tbody tr")];
const plan = planRows.map(row => ({
    day: row.cells[0].textContent.trim(),
    type: row.cells[1].textContent.trim(),
    exercises: row.cells[2].innerHTML.split(/<br\s*\/?>/i).map(text => text.trim())
}));
const fullDate = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", year: "numeric" });
let todayKey = dateKey(new Date());
let results;

function showResultsError(message) {
    $("results-error").textContent = message;
    $("results-error").hidden = false;
}

function readResults() {
    const raw = localStorage.getItem(profile.resultsKey);
    return raw === null ? { version: 1, entries: {} } : validateResults(JSON.parse(raw), profile);
}

function loadResults() {
    try {
        results = readResults();
        $("results-error").hidden = true;
    } catch (error) {
        results = null;
        showResultsError(`Nie można odczytać wyników. Nie nadpisujemy danych. Pola są zablokowane; sprawdź dostęp do pamięci i odśwież stronę. Szczegóły: ${error.message}`);
    }
}

const resultFields = {
    text: { label: "Wynik / notatka", placeholder: "Np. 30 min, 3 km, spokojne tempo" },
    sets: { label: "Serie", min: "1", step: "1" },
    reps: { label: "Powtórzenia / serię", min: "1", step: "1" },
    weight: { label: "Ciężar (kg)", min: "0", step: "any" },
    seconds: { label: "Czas / serię (s)", min: "0", step: "any" }
};

function formatResult(result) {
    if (Object.hasOwn(result, "text")) return result.text;
    const parts = [];
    if (result.sets !== null) parts.push(`Serie: ${result.sets}`);
    if (result.reps != null) parts.push(`Powt./serię: ${result.reps}`);
    if (result.weight != null) parts.push(`Ciężar: ${result.weight.toLocaleString("pl-PL")} kg`);
    if (result.seconds != null) parts.push(`Czas/serię: ${result.seconds.toLocaleString("pl-PL")} s`);
    return parts.join(" · ");
}

function exerciseForTitle(title) {
    const name = title.split(" - ")[0];
    const exercise = exercises.find(entry => entry.name === name);
    if (!exercise) throw new Error(`Brak definicji wyniku dla ćwiczenia: ${name}`);
    return exercise;
}

function resultCaption(last, emptyMessage) {
    if (!results) return "Ostatni wynik niedostępny.";
    return last ? `Ostatnio (${fullDate.format(parseDate(last.date))}): ${formatResult(last.result)}` : emptyMessage;
}

function renderWeeklyResults() {
    if (profile !== plans.k) return;
    for (const day of profile.trainingDays) {
        const items = plan[day].exercises.map(title => {
            const { id } = exerciseForTitle(title);
            const item = document.createElement("p");
            const summary = document.createElement("small");
            summary.className = "muted";
            summary.textContent = resultCaption(results && latestResult(results, todayKey, id), "Ostatnio: brak zapisu.");
            item.append(title, document.createElement("br"), summary);
            return item;
        });
        planRows[day].cells[2].replaceChildren(...items);
    }
}

function renderResultInputs(item) {
    const list = $("today").querySelector("ul");
    list.className = "exercise-results";
    list.replaceChildren();
    for (const title of item.exercises) {
        const exercise = exerciseForTitle(title);
        const li = document.createElement("li");
        const group = document.createElement("fieldset");
        group.dataset.exercise = exercise.id;
        group.dataset.date = todayKey;
        group.disabled = results === null;
        const legend = document.createElement("legend");
        legend.textContent = title;
        const previous = document.createElement("p");
        previous.className = "previous-result";
        previous.id = `${exercise.id}-previous`;
        const last = results ? previousResult(results, todayKey, exercise.id) : null;
        previous.textContent = resultCaption(last, "Ostatnio: brak wcześniejszego wyniku.");
        const fields = document.createElement("div");
        fields.className = "result-fields";
        const current = results?.entries[todayKey]?.[exercise.id] || emptyResult(exercise.id);
        for (const [field, value] of Object.entries(current)) {
            const definition = resultFields[field];
            const label = document.createElement("label");
            const assistedWeight = field === "weight" && exercise.id === profile.assistedExercise;
            label.textContent = assistedWeight ? "Ciężar (kg; minus = asysta)" : definition.label;
            const input = document.createElement(field === "text" ? "textarea" : "input");
            input.id = `${exercise.id}-${field}`;
            input.dataset.field = field;
            input.setAttribute("aria-describedby", previous.id);
            label.htmlFor = input.id;
            if (field === "text") {
                input.rows = 2;
                input.maxLength = 2000;
                input.placeholder = definition.placeholder;
            } else {
                input.type = "number";
                if (!assistedWeight) input.min = definition.min;
                input.step = definition.step;
                input.inputMode = assistedWeight ? "text" : ["sets", "reps"].includes(field) ? "numeric" : "decimal";
            }
            input.value = value ?? "";
            label.append(input);
            fields.append(label);
        }
        const feedback = document.createElement("p");
        feedback.className = "result-feedback";
        feedback.setAttribute("role", "status");
        feedback.setAttribute("aria-live", "polite");
        group.append(legend, previous, fields, feedback);
        li.append(group);
        list.append(li);
    }
}

function saveResult(event) {
    const input = event.target;
    if (!input.matches("[data-field]") || !input.dataset.dirty) return;
    const group = input.closest("fieldset");
    const feedback = group.querySelector(".result-feedback");
    try {
        if (!input.checkValidity()) {
            input.reportValidity();
            throw new Error(input.validationMessage);
        }
        const latest = readResults();
        const id = group.dataset.exercise;
        const key = group.dataset.date;
        const current = latest.entries[key]?.[id] || emptyResult(id);
        const value = input.dataset.field === "text" ? input.value : input.value === "" ? null : input.valueAsNumber;
        const next = setExerciseResult(latest, key, id, { ...current, [input.dataset.field]: value }, new Date(), profile);
        localStorage.setItem(profile.resultsKey, JSON.stringify(next));
        results = next;
        delete input.dataset.dirty;
        $("results-error").hidden = true;
        feedback.textContent = "Zapisano automatycznie.";
    } catch (error) {
        feedback.textContent = "Nie zapisano zmiany.";
        showResultsError(`Nie zapisano wyniku. Wpisana wartość pozostaje w polu; popraw ją lub spróbuj ponownie po sprawdzeniu pamięci przeglądarki. Szczegóły: ${error.message}`);
        return false;
    }
    renderWeeklyResults();
    return true;
}

function renderToday() {
    const today = parseDate(todayKey);
    const weekday = dayIndex(today);
    const item = plan[weekday];
    const training = profile.trainingDays.includes(weekday);
    $("today").innerHTML = `
        <p class="eyebrow">DZISIAJ · ${item.day.toLocaleUpperCase("pl-PL")} · <time datetime="${todayKey}">${fullDate.format(today)}</time></p>
        <h2 id="today-heading">${training ? item.type : "Dzisiaj regeneracja"}</h2>
        <ul>${item.exercises.map(exercise => `<li>${exercise}</li>`).join("")}</ul>`;
    if (!training) {
        const note = document.createElement("p");
        note.textContent = "Odpoczynek jest częścią planu.";
        if (profile === plans.k) {
            const nextDay = profile.trainingDays.find(day => day > weekday) ?? profile.trainingDays[0];
            note.textContent = `Następny trening: ${plan[nextDay].day.toLocaleLowerCase("pl-PL")} — ${plan[nextDay].type}.`;
        }
        $("today").append(note);
    } else {
        const help = document.createElement("p");
        help.className = "results-help";
        help.textContent = "Wyniki zapisują się w tej przeglądarce po opuszczeniu pola. Poniżej tylko ostatni wcześniejszy zapis każdego ćwiczenia.";
        $("today").querySelector("ul").before(help);
        renderResultInputs(item);
        const warmup = document.createElement("details");
        const strengthDay = item.type.startsWith("Siła");
        warmup.innerHTML = `
            <summary>Rozgrzewka przed treningiem</summary>
            ${strengthDay ? `
                <p>Około 6 minut + serie przygotowawcze. Zawsze ten sam schemat.</p>
                <ol>
                    <li><strong>Energiczny marsz lub rowerek</strong> — 3 minuty.</li>
                    <li><strong>Przysiad bez ciężaru</strong> — 8 powtórzeń.</li>
                    <li><strong>Skłon biodrowy bez ciężaru</strong> — 8 powtórzeń, biodra w tył jak do RDL.</li>
                    <li><strong>Pompki przy ścianie lub wysokim podparciu</strong> — 8 powtórzeń.</li>
                    <li><strong>Lekkie wiosłowanie gumą lub na wyciągu</strong> — 10 powtórzeń.</li>
                </ol>
                <p>Następnie przed każdym ćwiczeniem:</p>
                <ul>
                    <li><strong>Pierwsze ćwiczenie:</strong> 2–3 krótkie serie ze stopniowym dokładaniem ciężaru.</li>
                    <li><strong>Kolejne ćwiczenia:</strong> zwykle 1–2 serie przygotowawcze.</li>
                    <li><strong>W podciąganiu:</strong> łatwiejszy wariant, np. z podparciem lub wspomaganiem.</li>
                </ul>
                <p>Serie przygotowawcze nie wliczają się do serii z planu.
                Mają przygotować ruch, nie zmęczyć — bez dochodzenia do granicy możliwości.</p>
            ` : `
                <p>Pon. / śr. / pt. — około 6 minut. Zawsze ten sam schemat.</p>
                <ol>
                    <li><strong>Spokojny marsz → energiczny marsz</strong> — 4 minuty, stopniowo przyspieszając.</li>
                    <li><strong>Wspięcia na palce</strong> — 10 powtórzeń.</li>
                    <li><strong>Naprzemienne unoszenie kolan w marszu</strong> — 30 sekund.</li>
                    <li><strong>Dwa krótkie odcinki bardzo lekkiego truchtu</strong> — po 20 sekund,
                    przedzielone 20 sekundami marszu.</li>
                </ol>
                <p>Potem zaczynasz marszobieg spokojnym tempem. Przed dodatkami wystarczy
                jedna lekka seria każdego ćwiczenia — np. krótszy plank lub Wall Sit,
                mniejszy ciężar na ramiona.</p>
            `}
            <p>Wszystko w komfortowym zakresie. Przy bólu nie forsuj ruchu.</p>`;
        $("today").append(warmup);
    }
}

function render() {
    renderToday();
    renderWeeklyResults();
    planRows.forEach((row, index) => {
        row.classList.toggle("is-today", index === dayIndex(parseDate(todayKey)));
    });
}

function refreshDate() {
    const nextKey = dateKey(new Date());
    if (nextKey !== todayKey) {
        const pending = $("today").querySelector("[data-dirty]");
        if (pending && !saveResult({ target: pending })) return;
        todayKey = nextKey;
        loadResults();
        render();
    }
}
window.addEventListener("pageshow", refreshDate);
document.addEventListener("focusout", saveResult);
document.addEventListener("input", event => {
    if (event.target.matches("[data-field]")) {
        event.target.dataset.dirty = "true";
        event.target.closest("fieldset").querySelector(".result-feedback").textContent = "Niezapisana zmiana — opuść pole, aby zapisać.";
    }
});
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshDate();
});
setInterval(refreshDate, 60000);

loadResults();
render();
$("tracker").hidden = false;
