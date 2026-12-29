import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { CalendarDays, Check, CircleAlert, Clock3, Download, FileText, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { isNativeAndroid, pickNativeDocument, scheduleLifeItemReminder, shareLifeItem } from "@/lib/native-android";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { getConsistencyStats, getLocalDateKey } from "@/lib/date";
import { isKind, kindForSection, kinds, parseSection, type Kind, type Section } from "@/lib/sections";

export const Route = createFileRoute("/_authenticated/app")({
  validateSearch: (search: Record<string, unknown>): { section: Section } => ({
    section: parseSection(search["section"]),
  }),
  // First visit after signing up goes through onboarding.
  beforeLoad: async ({ context }) => {
    const { data } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", context.user.id)
      .maybeSingle();
    if (data && !data.onboarding_completed) throw redirect({ to: "/onboarding" });
  },
  head: () => ({
    meta: [
      { title: "Your workspace — EVENORA" },
      { name: "description", content: "Your EVENORA workspace: tasks, bills, repairs and everything else in one calm place." },
      { property: "og:title", content: "Your workspace — EVENORA" },
      { property: "og:description", content: "Your EVENORA workspace: tasks, bills, repairs and everything else in one calm place." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Workspace,
});

function Workspace() {
  const { section } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<Kind>("task");
  const [due, setDue] = useState("");
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const sectionKind = kindForSection(section);

  const itemsQuery = useQuery({
    queryKey: ["life_items", user.id, section],
    queryFn: async () => {
      let request = supabase
        .from("life_items")
        .select("id, title, kind, due_date, status, notes, created_at")
        .order("created_at", { ascending: false });
      if (sectionKind) request = request.eq("kind", sectionKind);
      const { data, error } = await request;
      if (error) throw error;
      return data;
    },
  });

  const documentsQuery = useQuery({
    queryKey: ["documents", user.id],
    enabled: section === "Documents",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("id, file_name, storage_path, byte_size, created_at, life_item_id")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return Promise.all((data ?? []).map(async (document) => {
        const { data: signed, error: signedError } = await supabase.storage
          .from("evenora-private")
          .createSignedUrl(document.storage_path, 300);
        return { ...document, signedUrl: signedError ? null : signed?.signedUrl ?? null };
      }));
    },
  });

  const activityQuery = useQuery({
    queryKey: ["completion_activity", user.id],
    enabled: section === "Today",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("life_item_completions")
        .select("completed_at")
        .eq("user_id", user.id)
        .order("completed_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const items = itemsQuery.data ?? [];
  const documents = documentsQuery.data ?? [];
  const completionTimestamps = activityQuery.data?.map((entry) => entry.completed_at) ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["life_items", user.id] });
  const [limitReached, setLimitReached] = useState(false);
  const onError = (error: Error) => {
    if (error.message.includes("PLAN_LIMIT")) {
      setLimitReached(true);
      setShowAdd(false);
      setMessage("You've reached this month's Free plan record limit. Upgrade to add more.");
    } else setMessage(error.message);
  };

  const addItem = useMutation({
    mutationFn: async () => {
      const { data: created, error } = await supabase.from("life_items").insert({
        user_id: user.id,
        title: title.trim(),
        kind,
        due_date: due || null,
        status: "open",
      }).select("id").single();
      if (error) throw error;

      if (selectedFile) {
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "attachment";
        const storagePath = `${user.id}/${created.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("evenora-private")
          .upload(storagePath, selectedFile, { contentType: selectedFile.type || "application/octet-stream", upsert: false });
        if (uploadError) {
          await supabase.from("life_items").delete().eq("id", created.id);
          throw new Error(`The record was not saved because the file could not be uploaded: ${uploadError.message}`);
        }
        const { error: metadataError } = await supabase.from("documents").insert({
          user_id: user.id, life_item_id: created.id, storage_path: storagePath,
          file_name: selectedFile.name, mime_type: selectedFile.type || null, byte_size: selectedFile.size,
        });
        if (metadataError) {
          await supabase.storage.from("evenora-private").remove([storagePath]);
          await supabase.from("life_items").delete().eq("id", created.id);
          throw new Error(`The record was not saved because document details could not be stored: ${metadataError.message}`);
        }
      }
      return created.id as string;
    },
    onSuccess: async (createdId) => {
      setTitle("");
      setDue("");
      setSelectedFile(null);
      setShowAdd(false);
      let savedMessage = selectedFile ? "Record and private document saved to your EVENORA account." : "Saved to your EVENORA account."; 
      if (due && isNativeAndroid()) {
        try {
          const reminder = await scheduleLifeItemReminder(createdId, title.trim(), due);
          if (reminder === "scheduled") savedMessage += " An Android notification is set for 9:00 AM on the due date.";
          else if (reminder === "permission-denied") savedMessage += " Allow notifications in Android settings to receive due-date alerts.";
          else if (reminder === "past") savedMessage += " The due date has already passed, so no notification was scheduled.";
        } catch {
          savedMessage += " The record was saved, but Android could not schedule its notification.";
        }
      }
      setMessage(savedMessage);
      void refresh();
      if (selectedFile) void queryClient.invalidateQueries({ queryKey: ["documents", user.id] });
    },
    onError,
  });

  const toggleItemStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("life_items").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ["completion_activity", user.id] });
    },
    onError,
  });

  const deleteDocument = useMutation({
    mutationFn: async (document: { id: string; storage_path: string }) => {
      const { error: storageError } = await supabase.storage.from("evenora-private").remove([document.storage_path]);
      if (storageError) throw storageError;
      const { error } = await supabase.from("documents").delete().eq("id", document.id).eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["documents", user.id] }),
    onError: (error: Error) => setMessage(`We couldn't remove that file: ${error.message}`),
  });

  const deleteItem = useMutation({
    mutationFn: async (id: string) => {
      const { data: linkedDocuments, error: lookupError } = await supabase
        .from("documents")
        .select("id, storage_path")
        .eq("life_item_id", id)
        .eq("user_id", user.id);
      if (lookupError) throw lookupError;
      if (linkedDocuments?.length) {
        const { error: storageError } = await supabase.storage
          .from("evenora-private")
          .remove(linkedDocuments.map((document) => document.storage_path));
        if (storageError) throw storageError;
        const { error: metadataError } = await supabase.from("documents")
          .delete().in("id", linkedDocuments.map((document) => document.id)).eq("user_id", user.id);
        if (metadataError) throw metadataError;
      }
      const { error } = await supabase.from("life_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ["documents", user.id] });
    },
    onError,
  });

  const now = new Date();
  const today = getLocalDateKey(now);
  const consistency = useMemo(
    () => getConsistencyStats(completionTimestamps, new Date(`${today}T12:00:00`)),
    [completionTimestamps, today],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter((item) =>
      `${item.title} ${item.kind} ${item.status}`.toLowerCase().includes(q),
    );
    // Today includes overdue, due-today, and undated open records, but not future work.
    return section === "Today"
      ? filtered.filter((item) => item.status !== "completed" && (!item.due_date || item.due_date <= today))
      : filtered;
  }, [items, query, section, today]);

  function openAdd() {
    setKind(sectionKind ?? "task");
    setSelectedFile(null);
    setShowAdd(true);
  }

  function submitAdd(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    addItem.mutate();
  }

  const loadError = itemsQuery.error ? itemsQuery.error.message : "";
  const notice = message || loadError;

  return (
    <AppShell crumb={section} activeSection={section}>
          <div className="ev-welcome-row">
            <div>
              <p className="ev-eyebrow">YOUR PERSONAL SPACE</p>
              <h1>{section}</h1>
              <p className="ev-muted">
                {section === "Today"
                  ? "A clearer view of what needs your attention."
                  : `Keep your ${section.toLowerCase()} organised and moving forward.`}
              </p>
            </div>
            <button className="ev-primary ev-add-main" onClick={openAdd}>
              <Plus size={18} /> Add anything
            </button>
          </div>

          {notice && (
            <div className="ev-notice ev-inline-notice">
              <span>
                {notice}{" "}
                {limitReached && (
                  <Link to="/billing" className="ev-inline-link">
                    See plans
                  </Link>
                )}
              </span>
              <button onClick={() => { setMessage(""); setLimitReached(false); }} aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          )}

          <div className="ev-summary-grid">
            <Summary
              icon={<CircleAlert />}
              label="Needs attention"
              value={items.filter((x) => x.status === "open").length}
            />
            <Summary
              icon={<CalendarDays />}
              label="Upcoming"
              value={items.filter((x) => x.due_date && x.due_date >= today && x.status !== "completed").length}
            />
            <Summary
              icon={<Check />}
              label="Completed"
              value={items.filter((x) => x.status === "completed").length}
            />
          </div>

          {section === "Today" && (
            <section className="ev-consistency-card" aria-label="Your consistency this week">
              <div className="ev-consistency-main">
                <span className="ev-consistency-mark" aria-hidden="true">✦</span>
                <div>
                  <p className="ev-eyebrow">YOUR MOMENTUM</p>
                  <h2>{consistency.currentStreak} day{consistency.currentStreak === 1 ? "" : "s"} in a row</h2>
                  <p className="ev-muted">Small steps count. A completed responsibility keeps your progress moving.</p>
                </div>
              </div>
              {activityQuery.isError && <p className="ev-muted">Progress history is temporarily unavailable.</p>}
              <div className="ev-consistency-stats">
                <div><strong>{consistency.activeDaysThisWeek}/7</strong><small>Active days · 7 days</small></div>
                <div><strong>{consistency.bestStreak}</strong><small>Personal best</small></div>
              </div>
              <div className="ev-week-dots" aria-label={`${consistency.activeDaysThisWeek} active days in the last seven days`}>
                {Array.from({ length: 7 }, (_, index) => {
                  const date = new Date(now);
                  date.setDate(now.getDate() - (6 - index));
                  const key = getLocalDateKey(date);
                  const active = completionTimestamps.some((timestamp) => getLocalDateKey(new Date(timestamp)) === key);
                  return <span key={key} className={active ? "ev-week-dot ev-week-dot-active" : "ev-week-dot"} title={date.toLocaleDateString(undefined, { weekday: "long" })} />;
                })}
              </div>
            </section>
          )}

          <section className="ev-panel">
            <div className="ev-panel-head">
              <div>
                <h2>{section === "Today" ? "Your responsibilities" : `${section} records`}</h2>
                <p className="ev-muted">Your records, saved to your account.</p>
              </div>
              <div className="ev-searchbox">
                <Search size={16} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search records"
                  aria-label="Search records"
                />
              </div>
            </div>
            {itemsQuery.isPending ? (
              <div className="ev-empty">Loading your records…</div>
            ) : visible.length === 0 ? (
              <div className="ev-empty-state">
                <div className="ev-empty-icon">
                  <Sparkles />
                </div>
                <h3>Nothing here yet</h3>
                <p className="ev-muted">Add a responsibility and EVENORA will keep it organised here.</p>
                <button className="ev-secondary" onClick={openAdd}>
                  <Plus size={16} /> Add your first record
                </button>
              </div>
            ) : (
              <div className="ev-item-list">
                {visible.map((item) => (
                  <div className="ev-life-item" key={item.id}>
                    <button
                      className={`ev-check-circle ${item.status === "completed" ? "ev-done" : ""}`}
                      onClick={() => toggleItemStatus.mutate({
                        id: item.id,
                        status: item.status === "completed" ? "open" : "completed",
                      })}
                      disabled={toggleItemStatus.isPending}
                      aria-label={item.status === "completed" ? "Reopen record" : "Mark completed"}
                      title={item.status === "completed" ? "Reopen record" : "Mark completed"}
                    >
                      <Check size={15} />
                    </button>
                    <div className="ev-item-copy">
                      <b>{item.title}</b>
                      <small>
                        {item.kind.replace("_", " ")}{" "}
                        {item.due_date
                          ? `· ${item.due_date < today && item.status !== "completed" ? "Overdue · " : "Due "}${new Date(item.due_date + "T00:00:00").toLocaleDateString()}`
                          : ""}
                      </small>
                    </div>
                    <span className={`ev-status ev-${item.status}`}>{item.status.replace("_", " ")}</span>
                    <button className="ev-delete-button" type="button" onClick={() => { void shareLifeItem(item.title, `${item.kind.replace("_", " ")}${item.due_date ? ` · Due ${item.due_date}` : ""} · ${item.status}`); }} aria-label={`Share ${item.title}`} title="Share record">
                      <span aria-hidden="true">↗</span>
                    </button>
                    <button
                      className="ev-delete-button"
                      onClick={() => {
                        if (window.confirm("Delete this record? This cannot be undone.")) {
                          deleteItem.mutate(item.id);
                        }
                      }}
                      aria-label="Delete record"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {section === "Documents" && (
            <section className="ev-panel ev-documents-panel">
              <div className="ev-panel-head">
                <div>
                  <h2>Private attachments</h2>
                  <p className="ev-muted">Files are stored in your private EVENORA space.</p>
                </div>
                <span className="ev-document-count">{documents.length} file{documents.length === 1 ? "" : "s"}</span>
              </div>
              {documentsQuery.isPending ? (
                <div className="ev-empty">Loading your files…</div>
              ) : documentsQuery.error ? (
                <div className="ev-notice">We couldn't load your files. Please try again.</div>
              ) : documents.length === 0 ? (
                <div className="ev-documents-empty"><FileText size={20} /><span>No attachments yet. Add a document record and attach a file.</span></div>
              ) : (
                <div className="ev-document-list">
                  {documents.map((document) => (
                    <div className="ev-document-row" key={document.id}>
                      <span className="ev-document-icon"><FileText size={17} /></span>
                      <div className="ev-document-copy"><b>{document.file_name}</b><small>{document.byte_size ? `${(document.byte_size / 1024 / 1024).toFixed(2)} MB` : "File"} · {new Date(document.created_at).toLocaleDateString()}</small></div>
                      {document.signedUrl ? <a className="ev-secondary ev-document-download" href={document.signedUrl} target="_blank" rel="noreferrer"><Download size={14} /> Open</a> : <span className="ev-muted">Unavailable</span>}
                      <button className="ev-delete-button" type="button" disabled={deleteDocument.isPending} onClick={() => { if (window.confirm(`Delete ${document.file_name}?`)) deleteDocument.mutate({ id: document.id, storage_path: document.storage_path }); }} aria-label={`Delete ${document.file_name}`} title="Delete file"><Trash2 size={15} /></button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <div className="ev-bottom-note">
            <Clock3 size={16} /> EVENORA helps you remember what matters. You stay in control of every action.
          </div>

      {showAdd && (
        <div
          className="ev-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) { setShowAdd(false); setSelectedFile(null); }
          }}
        >
          <form className="ev-modal" onSubmit={submitAdd}>
            <div className="ev-modal-head">
              <div>
                <p className="ev-eyebrow">CAPTURE A RESPONSIBILITY</p>
                <h2>Add anything</h2>
              </div>
              <button type="button" className="ev-icon-button" onClick={() => { setShowAdd(false); setSelectedFile(null); }} aria-label="Close">
                <X />
              </button>
            </div>
            <label>
              What do you need to remember?
              <input
                autoFocus
                required
                maxLength={300}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Follow up with the plumber"
              />
            </label>
            <div className="ev-form-grid">
              <label>
                Type
                <select
                  value={kind}
                  onChange={(e) => {
                    if (isKind(e.target.value)) setKind(e.target.value);
                  }}
                >
                  {kinds.map((x) => (
                    <option key={x} value={x}>
                      {x.charAt(0).toUpperCase() + x.slice(1).replace("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Due date
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
              </label>
            </div>
            {kind === "document" && (
              <label className="ev-file-picker">
                Attach a file (optional)
                {isNativeAndroid() ? (
                  <button type="button" className="ev-secondary" onClick={() => {
                    void pickNativeDocument().then((file) => {
                      if (!file) return;
                      if (file.size > 10 * 1024 * 1024) {
                        setSelectedFile(null);
                        setMessage("Choose a file smaller than 10 MB.");
                      } else {
                        setSelectedFile(file);
                        setMessage("");
                      }
                    }).catch((error: unknown) => setMessage(error instanceof Error ? error.message : "We couldn’t open Android’s file picker."));
                  }}>Choose from device</button>
                ) : (
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      if (file && file.size > 10 * 1024 * 1024) {
                        setSelectedFile(null);
                        setMessage("Choose a file smaller than 10 MB.");
                        e.currentTarget.value = "";
                      } else {
                        setSelectedFile(file);
                        setMessage("");
                      }
                    }}
                  />
                )}
                <small>{selectedFile ? `${selectedFile.name} · ${(selectedFile.size / 1024 / 1024).toFixed(2)} MB` : "PDF, images, Office files or text · up to 10 MB"}</small>
              </label>
            )}
            <div className="ev-modal-actions">
              <button type="button" className="ev-secondary" onClick={() => { setShowAdd(false); setSelectedFile(null); }}>
                Cancel
              </button>
              <button className="ev-primary" type="submit" disabled={addItem.isPending}>
                Save record
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}

function Summary({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="ev-summary-card">
      <div className="ev-summary-icon">{icon}</div>
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </div>
  );
}
