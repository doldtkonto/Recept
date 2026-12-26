"use client";

import { LEAVE_MESSAGE, shouldConfirmLeave } from "@/lib/form-sync";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveRecipe } from "@/app/(site)/admin/actions";
import { prepareImage } from "@/lib/client-image";
import { parseQuantity, quantityToInput } from "@/lib/parse-quantity";
import { DIFFICULTIES, UNITS, slugify } from "@/lib/recipe-basics";
import { ArrowDownIcon, ArrowUpIcon, CloseIcon, ImageIcon, MinusIcon, PlusIcon } from "../icons";

export type RecipeFormInitial = {
  id?: number;
  /** Receptets version (updated_at) när formuläret öppnades; krävs vid redigering. */
  version?: string;
  title: string;
  description: string;
  servings: number;
  minutes: number | null;
  difficulty: string | null;
  categories: string[];
  imageUrl: string | null;
  ingredients: { quantity: number | null; unit: string | null; name: string }[];
  steps: string[];
};

type IngredientRow = { key: number; quantity: string; unit: string; name: string };
type StepRow = { key: number; text: string };


const panel = "rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-6 sm:p-8";
const heading = "font-serif text-[1.75rem] font-medium leading-none text-cream sm:text-[2rem]";
const label = "block text-[0.7rem] uppercase tracking-[0.18em] text-muted";
const input =
  "block w-full rounded-xl border bg-ink px-3.5 py-3 text-base text-cream outline-none transition-colors placeholder:text-muted/50 focus:border-brass/70";
const border = (error?: string) => (error ? "border-brass-light/80" : "border-line");
const iconButton =
  "flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-muted sm:w-11 transition-colors hover:bg-ink hover:text-cream disabled:opacity-30 disabled:hover:bg-transparent";
const addButton =
  "mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-xs uppercase tracking-[0.16em] text-cream transition-colors hover:border-brass/60";

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="mt-1.5 text-sm text-brass-light">
      {error}
    </p>
  );
}

function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function RecipeForm({ initial, allCategories }: { initial: RecipeFormInitial; allCategories: string[] }) {
  const nextKey = useRef(1);
  const key = () => nextKey.current++;

  // Versionen låses när formuläret öppnas. Om sidan hämtas på nytt (t.ex. när appen visas igen)
  // får formuläret inte den nya versionen – då skulle en äldre version kunna skriva över en nyare.
  const [version] = useState(initial.version);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [servings, setServings] = useState(initial.servings);
  const [minutes, setMinutes] = useState(initial.minutes == null ? "" : String(initial.minutes));
  const [difficulty, setDifficulty] = useState<string>(initial.difficulty ?? "");
  const [categories, setCategories] = useState<string[]>(initial.categories);
  const [categoryOptions, setCategoryOptions] = useState<string[]>(() => {
    const all = [...allCategories];
    for (const c of initial.categories) if (!all.some((a) => slugify(a) === slugify(c))) all.push(c);
    return all.sort((a, b) => a.localeCompare(b, "sv"));
  });
  const [newCategory, setNewCategory] = useState("");
  const [ingredients, setIngredients] = useState<IngredientRow[]>(() =>
    (initial.ingredients.length ? initial.ingredients : [{ quantity: null, unit: null, name: "" }]).map((i) => ({
      key: key(),
      quantity: quantityToInput(i.quantity),
      unit: i.unit ?? "",
      name: i.name,
    })),
  );
  const [steps, setSteps] = useState<StepRow[]>(() => (initial.steps.length ? initial.steps : [""]).map((text) => ({ key: key(), text })));

  const [imagePreview, setImagePreview] = useState<string | null>(initial.imageUrl);
  // Förhandsbilder från blob:-adresser håller filen i minnet tills de frigörs: frigör den
  // föregående när bilden byts eller tas bort, och den sista när formuläret försvinner.
  const lastBlobPreview = useRef<string | null>(null);
  const showPreview = (url: string | null) => {
    if (lastBlobPreview.current && lastBlobPreview.current !== url) URL.revokeObjectURL(lastBlobPreview.current);
    lastBlobPreview.current = url?.startsWith("blob:") ? url : null;
    setImagePreview(url);
  };
  useEffect(
    () => () => {
      // En bild som fortfarande förbereds ska kasseras (och frigöras) i stället för att visas.
      imageChoice.current++;
      if (lastBlobPreview.current) URL.revokeObjectURL(lastBlobPreview.current);
    },
    [],
  );
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const focusKey = useRef<string | null>(null);

  // Varna om man lämnar sidan med osparade ändringar.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    // Länkar inom kokboken (t.ex. menyn) byter sida utan att beforeunload körs: fråga först.
    // Lyssnaren ligger i fångstfasen på document, före routerns egen klickhantering.
    const onLinkClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement)) return;
      const click = {
        href: link.href,
        target: link.target,
        download: link.hasAttribute("download"),
        button: e.button,
        modified: e.metaKey || e.ctrlKey || e.shiftKey || e.altKey,
      };
      if (shouldConfirmLeave(click, window.location.href) && !window.confirm(LEAVE_MESSAGE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    document.addEventListener("click", onLinkClick, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onLinkClick, true);
    };
  }, [dirty]);

  // Flytta fokus till nyss tillagd rad.
  useEffect(() => {
    if (!focusKey.current) return;
    document.getElementById(focusKey.current)?.focus();
    focusKey.current = null;
  });

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setDirty(true);
  };

  // ---- Bild ----
  // Varje bildval får ett nummer; bara det senaste valets resultat används, även om ett
  // tidigare (större) val blir klart senare.
  const imageChoice = useRef(0);
  async function onImageChosen(file: File | undefined) {
    if (!file) return;
    const choice = ++imageChoice.current;
    setImageBusy(true);
    const result = await prepareImage(file);
    if (choice !== imageChoice.current) {
      if ("previewUrl" in result) URL.revokeObjectURL(result.previewUrl);
      return;
    }
    setImageBusy(false);
    if (fileInput.current) fileInput.current.value = "";
    if ("error" in result) {
      setErrors((e) => ({ ...e, image: result.error }));
      return;
    }
    setErrors(({ image: _, ...rest }) => rest);
    setImageBlob(result.blob);
    showPreview(result.previewUrl);
    setRemoveImage(false);
    setDirty(true);
  }

  function onRemoveImage() {
    imageChoice.current++; // en bild som fortfarande förbereds ska inte dyka upp efteråt
    // Töm filfältet, så att samma fil kan väljas igen (annars utlöses ingen ändring, b5d09509).
    if (fileInput.current) fileInput.current.value = "";
    setImageBusy(false);
    setImageBlob(null);
    showPreview(null);
    setRemoveImage(Boolean(initial.imageUrl));
    setDirty(true);
  }

  // ---- Kategorier ----
  const isSelected = (name: string) => categories.some((c) => slugify(c) === slugify(name));
  function toggleCategory(name: string) {
    setCategories((list) => (isSelected(name) ? list.filter((c) => slugify(c) !== slugify(name)) : [...list, name]));
    setDirty(true);
  }
  function addCategory() {
    const name = newCategory.trim().replace(/\s+/g, " ");
    if (!name || !slugify(name)) return;
    const existing = categoryOptions.find((c) => slugify(c) === slugify(name));
    if (!existing) setCategoryOptions((o) => [...o, name].sort((a, b) => a.localeCompare(b, "sv")));
    if (!isSelected(existing ?? name)) setCategories((list) => [...list, existing ?? name]);
    setNewCategory("");
    setDirty(true);
  }

  // ---- Ingredienser ----
  const updateIngredient = (k: number, field: keyof Omit<IngredientRow, "key">, value: string) => {
    setIngredients((rows) => rows.map((r) => (r.key === k ? { ...r, [field]: value } : r)));
    setDirty(true);
  };
  function addIngredient(afterIndex?: number) {
    const row = { key: key(), quantity: "", unit: "", name: "" };
    setIngredients((rows) => {
      const i = afterIndex ?? rows.length - 1;
      return [...rows.slice(0, i + 1), row, ...rows.slice(i + 1)];
    });
    focusKey.current = `ing-${row.key}-quantity`;
    setDirty(true);
  }

  // ---- Steg ----
  function addStep() {
    const row = { key: key(), text: "" };
    setSteps((rows) => [...rows, row]);
    focusKey.current = `step-${row.key}`;
    setDirty(true);
  }

  // ---- Spara ----
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const filledIngredients = ingredients.filter((r) => r.quantity.trim() || r.unit.trim() || r.name.trim());
    const payloadIngredients = filledIngredients.map((r) => {
      const q = parseQuantity(r.quantity);
      if ("error" in q) nextErrors[`ing-${r.key}-quantity`] = q.error;
      if (!r.name.trim()) nextErrors[`ing-${r.key}-name`] = "Skriv vad ingrediensen heter";
      return { quantity: "error" in q ? null : q.value, unit: r.unit.trim() || null, name: r.name.trim() };
    });
    const filledSteps = steps.filter((s) => s.text.trim());

    if (!title.trim()) nextErrors.title = "Receptet behöver en titel";
    if (!filledIngredients.length) nextErrors.ingredients = "Lägg till minst en ingrediens";
    if (!filledSteps.length) nextErrors.steps = "Lägg till minst ett steg";
    const minutesValue = minutes.trim() ? Number(minutes) : null;
    if (minutesValue != null && (!Number.isInteger(minutesValue) || minutesValue < 0)) nextErrors.minutes = "Ange tiden i hela minuter";

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setMessage("Kontrollera de markerade fälten.");
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      servings,
      minutes: minutesValue,
      difficulty: difficulty || null,
      categories,
      ingredients: payloadIngredients,
      steps: filledSteps.map((s) => s.text.trim()),
    };

    const fd = new FormData();
    fd.set("data", JSON.stringify(payload));
    if (initial.id) fd.set("id", String(initial.id));
    if (version) fd.set("version", version);
    if (imageBlob) fd.set("image", imageBlob, imageBlob.type === "image/jpeg" ? "bild.jpg" : "bild.webp");
    if (removeImage) fd.set("removeImage", "1");

    setMessage(null);
    startTransition(async () => {
      setDirty(false);
      let result: Awaited<ReturnType<typeof saveRecipe>>;
      try {
        result = await saveRecipe(fd);
      } catch {
        // T.ex. ingen anslutning. Formuläret och allt du skrivit finns kvar.
        setDirty(true);
        setMessage("Ingen anslutning – receptet sparades inte. Dina ändringar finns kvar; försök igen när du har nät.");
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      if (!result) return; // sparat – servern skickar vidare till receptet
      setDirty(true);
      // Översätt serverns fältnamn (t.ex. ingredients.2.name) till formulärets rader.
      const mapped: Record<string, string> = {};
      for (const [path, msg] of Object.entries(result.fieldErrors)) {
        const [section, index, field] = path.split(".");
        if (section === "ingredients" && index !== undefined && filledIngredients[Number(index)]) {
          mapped[`ing-${filledIngredients[Number(index)].key}-${field ?? "name"}`] = msg;
        } else if (section === "steps" && index !== undefined && filledSteps[Number(index)]) {
          mapped[`step-${filledSteps[Number(index)].key}`] = msg;
        } else {
          mapped[section] = msg;
        }
      }
      setErrors(mapped);
      setMessage(result.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const err = (k: string) => errors[k];
  const describedBy = (k: string) => (errors[k] ? `${k}-error` : undefined);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6 md:space-y-8">
      {message ? (
        <div role="alert" className="rounded-[var(--radius-card)] border border-brass/50 bg-brass/10 px-5 py-4 text-sm text-cream">
          {message}
        </div>
      ) : null}

      {/* Bild */}
      <section aria-labelledby="sec-bild" className={panel}>
        <h2 id="sec-bild" className={heading}>
          Bild
        </h2>
        <div className="mt-5 overflow-hidden rounded-xl border border-line/70 bg-ink">
          {imagePreview ? (
            <img src={imagePreview} alt="Förhandsvisning av receptbilden" className="aspect-[16/9] w-full object-cover" />
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-3 text-muted transition-colors hover:text-cream"
            >
              <span className="text-brass">
                <ImageIcon size={34} />
              </span>
              <span className="text-sm">{imageBusy ? "Förbereder bilden …" : "Välj en bild"}</span>
            </button>
          )}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          id="image"
          aria-describedby="image-hint"
          onChange={(e) => onImageChosen(e.target.files?.[0])}
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor="image" className={`${addButton} mt-0 cursor-pointer`}>
            <ImageIcon size={16} />
            {imagePreview ? "Byt bild" : "Välj bild"}
          </label>
          {imagePreview ? (
            <button type="button" onClick={onRemoveImage} className="rounded-full px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-muted hover:text-cream">
              Ta bort bild
            </button>
          ) : null}
        </div>
        <p id="image-hint" className="mt-3 text-xs text-muted">
          JPEG, PNG eller WebP. Bilden förminskas automatiskt innan den laddas upp.
        </p>
        <FieldError id="image-error" error={err("image")} />
      </section>

      {/* Grunduppgifter */}
      <section aria-labelledby="sec-grund" className={panel}>
        <h2 id="sec-grund" className={heading}>
          Grunduppgifter
        </h2>
        <div className="mt-6 space-y-5">
          <div>
            <label htmlFor="title" className={label}>
              Titel
            </label>
            <input
              id="title"
              value={title}
              onChange={(e) => change(setTitle)(e.target.value)}
              maxLength={120}
              aria-invalid={err("title") ? true : undefined}
              aria-describedby={describedBy("title")}
              className={`${input} mt-2 font-serif text-xl ${border(err("title"))}`}
              placeholder="T.ex. Mormors köttbullar"
            />
            <FieldError id="title-error" error={err("title")} />
          </div>
          <div>
            <label htmlFor="description" className={label}>
              Beskrivning
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => change(setDescription)(e.target.value)}
              rows={3}
              maxLength={2000}
              aria-describedby={describedBy("description")}
              className={`${input} mt-2 resize-y leading-relaxed ${border(err("description"))}`}
              placeholder="En kort beskrivning av rätten"
            />
            <FieldError id="description-error" error={err("description")} />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="minutes" className={label}>
                Tid (minuter)
              </label>
              <input
                id="minutes"
                value={minutes}
                onChange={(e) => change(setMinutes)(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                aria-invalid={err("minutes") ? true : undefined}
                aria-describedby={describedBy("minutes")}
                className={`${input} mt-2 ${border(err("minutes"))}`}
                placeholder="T.ex. 45"
              />
              <FieldError id="minutes-error" error={err("minutes")} />
            </div>
            <div>
              <span className={label} id="servings-label">
                Portioner
              </span>
              <div role="group" aria-labelledby="servings-label" className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-line text-cream hover:border-brass/60 disabled:opacity-35"
                  onClick={() => change(setServings)(Math.max(1, servings - 1))}
                  disabled={servings <= 1}
                  aria-label="Färre portioner"
                >
                  <MinusIcon size={18} />
                </button>
                <span className="min-w-12 text-center font-serif text-3xl text-cream" aria-live="polite">
                  {servings}
                </span>
                <button
                  type="button"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-line text-cream hover:border-brass/60 disabled:opacity-35"
                  onClick={() => change(setServings)(Math.min(100, servings + 1))}
                  disabled={servings >= 100}
                  aria-label="Fler portioner"
                >
                  <PlusIcon size={18} />
                </button>
              </div>
              <FieldError id="servings-error" error={err("servings")} />
            </div>
          </div>

          <fieldset>
            <legend className={label}>Svårighetsgrad</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {[{ value: "", text: "Ej angiven" }, ...DIFFICULTIES.map((d) => ({ value: d, text: d }))].map((o) => (
                <label
                  key={o.value || "none"}
                  className={`cursor-pointer rounded-full border px-4 py-2.5 text-center text-sm transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-1 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brass ${
                    difficulty === o.value ? "border-brass/70 bg-brass/10 text-cream" : "border-line text-muted hover:text-cream"
                  }`}
                >
                  <input type="radio" name="difficulty" value={o.value} checked={difficulty === o.value} onChange={() => change(setDifficulty)(o.value)} className="sr-only" />
                  {o.text}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      {/* Kategorier */}
      <section aria-labelledby="sec-kategorier" className={panel}>
        <h2 id="sec-kategorier" className={heading}>
          Kategorier
        </h2>
        <p className="mt-2 text-sm text-muted">Välj en eller flera, eller skapa en ny.</p>
        {categoryOptions.length ? (
          <div className="mt-5 flex flex-wrap gap-2.5">
            {categoryOptions.map((c) => {
              const on = isSelected(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCategory(c)}
                  className={`min-h-11 rounded-full border px-4 text-sm transition-colors ${on ? "border-brass/70 bg-brass/10 text-cream" : "border-line text-muted hover:text-cream"}`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        ) : null}
        <div className="mt-5 flex gap-2.5">
          <label htmlFor="new-category" className="sr-only">
            Ny kategori
          </label>
          <input
            id="new-category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addCategory();
              }
            }}
            maxLength={40}
            placeholder="Ny kategori"
            className={`${input} border-line`}
          />
          <button type="button" onClick={addCategory} className="shrink-0 rounded-xl border border-line px-4 text-xs uppercase tracking-[0.16em] text-cream hover:border-brass/60">
            Lägg till
          </button>
        </div>
        <FieldError id="categories-error" error={err("categories")} />
      </section>

      {/* Ingredienser */}
      <section aria-labelledby="sec-ingredienser" className={panel}>
        <h2 id="sec-ingredienser" className={heading}>
          Ingredienser
        </h2>
        <p className="mt-2 text-sm text-muted">
          Mängd skrivs som t.ex. <span className="text-cream">2</span>, <span className="text-cream">1,5</span> eller <span className="text-cream">1/2</span>. Lämna mängden tom för t.ex. salt och peppar.
        </p>
        <datalist id="units">
          {UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>

        <ol className="mt-5 space-y-3">
          {ingredients.map((row, i) => {
            const qErr = err(`ing-${row.key}-quantity`);
            const nErr = err(`ing-${row.key}-name`);
            return (
              <li key={row.key} className="rounded-xl border border-line/60 bg-ink/40 p-3 sm:border-0 sm:bg-transparent sm:p-0">
                {/* Mobil: mängd · enhet · knappar på första raden, namnet i full bredd under.
                    Större skärmar: allt på en rad. */}
                <div className="grid grid-cols-[4.5rem_6.25rem_minmax(0,1fr)] items-start gap-2 sm:grid-cols-[5.25rem_6.75rem_minmax(0,1fr)_auto]">
                    <div>
                      <label htmlFor={`ing-${row.key}-quantity`} className="sr-only">
                        Mängd, rad {i + 1}
                      </label>
                      <input
                        id={`ing-${row.key}-quantity`}
                        value={row.quantity}
                        onChange={(e) => updateIngredient(row.key, "quantity", e.target.value)}
                        inputMode="decimal"
                        placeholder="Mängd"
                        aria-invalid={qErr ? true : undefined}
                        aria-describedby={qErr ? `ing-${row.key}-quantity-error` : undefined}
                        className={`${input} px-3 tabular-nums ${border(qErr)}`}
                      />
                    </div>
                    <div>
                      <label htmlFor={`ing-${row.key}-unit`} className="sr-only">
                        Enhet, rad {i + 1}
                      </label>
                      <input
                        id={`ing-${row.key}-unit`}
                        value={row.unit}
                        onChange={(e) => updateIngredient(row.key, "unit", e.target.value)}
                        list="units"
                        maxLength={20}
                        autoCapitalize="none"
                        placeholder="Enhet"
                        className={`${input} border-line px-3`}
                      />
                    </div>
                    <div className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto">
                      <label htmlFor={`ing-${row.key}-name`} className="sr-only">
                        Ingrediens, rad {i + 1}
                      </label>
                      <input
                        id={`ing-${row.key}-name`}
                        value={row.name}
                        onChange={(e) => updateIngredient(row.key, "name", e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addIngredient(i);
                          }
                        }}
                        maxLength={120}
                        placeholder="Ingrediens"
                        aria-invalid={nErr ? true : undefined}
                        aria-describedby={nErr ? `ing-${row.key}-name-error` : undefined}
                        className={`${input} px-3 ${border(nErr)}`}
                      />
                    </div>
                  <div className="col-start-3 row-start-1 flex items-center justify-end self-center sm:col-start-4">
                    <button type="button" className={iconButton} onClick={() => change(setIngredients)(move(ingredients, i, -1))} disabled={i === 0} aria-label={`Flytta rad ${i + 1} upp`}>
                      <ArrowUpIcon size={17} />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      onClick={() => change(setIngredients)(move(ingredients, i, 1))}
                      disabled={i === ingredients.length - 1}
                      aria-label={`Flytta rad ${i + 1} ner`}
                    >
                      <ArrowDownIcon size={17} />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      onClick={() => change(setIngredients)(ingredients.length > 1 ? ingredients.filter((r) => r.key !== row.key) : [{ key: key(), quantity: "", unit: "", name: "" }])}
                      aria-label={`Ta bort rad ${i + 1}`}
                    >
                      <CloseIcon size={17} />
                    </button>
                  </div>
                </div>
                <FieldError id={`ing-${row.key}-quantity-error`} error={qErr} />
                <FieldError id={`ing-${row.key}-name-error`} error={nErr} />
              </li>
            );
          })}
        </ol>
        <FieldError id="ingredients-error" error={err("ingredients")} />
        <button type="button" onClick={() => addIngredient()} className={addButton}>
          <PlusIcon size={16} />
          Lägg till ingrediens
        </button>
      </section>

      {/* Tillagning */}
      <section aria-labelledby="sec-tillagning" className={panel}>
        <h2 id="sec-tillagning" className={heading}>
          Tillagning
        </h2>
        <ol className="mt-5 space-y-4">
          {steps.map((row, i) => {
            const sErr = err(`step-${row.key}`);
            return (
              <li key={row.key} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 sm:grid-cols-[2.75rem_minmax(0,1fr)]">
                <span aria-hidden="true" className="pt-2 font-serif text-3xl leading-none text-brass">
                  {i + 1}
                </span>
                <div>
                  <label htmlFor={`step-${row.key}`} className="sr-only">
                    Steg {i + 1}
                  </label>
                  <textarea
                    id={`step-${row.key}`}
                    value={row.text}
                    onChange={(e) => {
                      const text = e.target.value;
                      setSteps((rows) => rows.map((r) => (r.key === row.key ? { ...r, text } : r)));
                      setDirty(true);
                    }}
                    rows={Math.max(3, Math.ceil(row.text.length / 38) + 1)}
                    maxLength={2000}
                    placeholder={i === 0 ? "Beskriv första steget …" : "Nästa steg …"}
                    aria-invalid={sErr ? true : undefined}
                    aria-describedby={sErr ? `step-${row.key}-error` : undefined}
                    className={`${input} resize-y leading-relaxed ${border(sErr)}`}
                  />
                  <FieldError id={`step-${row.key}-error`} error={sErr} />
                  <div className="mt-1 flex justify-end">
                    <button type="button" className={`${iconButton} w-11`} onClick={() => change(setSteps)(move(steps, i, -1))} disabled={i === 0} aria-label={`Flytta steg ${i + 1} upp`}>
                      <ArrowUpIcon size={17} />
                    </button>
                    <button type="button" className={`${iconButton} w-11`} onClick={() => change(setSteps)(move(steps, i, 1))} disabled={i === steps.length - 1} aria-label={`Flytta steg ${i + 1} ner`}>
                      <ArrowDownIcon size={17} />
                    </button>
                    <button
                      type="button"
                      className={`${iconButton} w-11`}
                      onClick={() => change(setSteps)(steps.length > 1 ? steps.filter((r) => r.key !== row.key) : [{ key: key(), text: "" }])}
                      aria-label={`Ta bort steg ${i + 1}`}
                    >
                      <CloseIcon size={17} />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <FieldError id="steps-error" error={err("steps")} />
        <button type="button" onClick={addStep} className={addButton}>
          <PlusIcon size={16} />
          Lägg till steg
        </button>
      </section>

      {/* Spara */}
      <div className="flex flex-col-reverse items-stretch gap-3 border-t border-line/60 pt-6 sm:flex-row sm:items-center sm:justify-end">
        <Link href="/admin" className="rounded-xl px-5 py-3.5 text-center text-xs uppercase tracking-[0.16em] text-muted hover:text-cream">
          Avbryt
        </Link>
        <button
          type="submit"
          disabled={pending || imageBusy}
          className="rounded-xl bg-brass px-8 py-3.5 text-[0.8rem] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-brass-light disabled:opacity-60"
        >
          {pending ? "Sparar …" : initial.id ? "Spara ändringar" : "Spara recept"}
        </button>
      </div>
    </form>
  );
}
