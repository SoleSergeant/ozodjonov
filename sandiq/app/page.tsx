"use client";
import { useState, useEffect, useRef, createContext, useContext } from "react";
import {
  ListChecks,
  Folder,
  Clock3,
  Star,
  Trash2,
  Plus,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Search,
  Upload,
  List,
  LayoutGrid,
  SlidersHorizontal,
  X,
  Download,
  Play,
  Menu,
  MoreHorizontal,
  RotateCcw,
  FileText,
  Check,
  ArrowUp,
  ArrowDown,
  ChevronDown,
  FolderPlus,
  File,
  SquarePen,
  FolderInput,
} from "lucide-react";
import { Archive, type F, type State } from "../lib/archive";
import { Login } from "./login";
const Context = createContext<Archive | null>(null);
function useLink(f: F, needed = true) {
  const archive = useContext(Context)!;
  const [link, set] = useState("");
  useEffect(() => {
    if (!needed || f.demo) return;
    let active = true;
    const renew = () =>
      archive
        .link(f)
        .then((url) => {
          if (active) set(url);
        })
        .catch(() => {
          if (active) set("failed");
        });
    renew();
    const timer = setInterval(renew, 50 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [f.id, archive, needed]);
  return f.demo ? "/demo/" + f.demo : link;
}
const ext = (f: F) => (f.demo || f.name).split(".").pop()!.toLowerCase();
const size = (s: number) =>
  s >= 1048576
    ? (s / 1048576).toFixed(1) + " MB"
    : s >= 1024
      ? (s / 1024).toFixed(1) + " KB"
      : s + " B";
const views = ["All files", "Recent", "Starred", "Trash"],
  icons = [Folder, Clock3, Star, Trash2];
const kind = (f: F) =>
  f.demo
    ? (
        {
          mp4: "video",
          jpg: "image",
          svg: "image",
          pdf: "pdf",
          txt: "text",
        } as Record<string, string>
      )[ext(f)] || "other"
    : f.type === "application/pdf"
      ? "pdf"
      : f.type === "text/plain"
        ? "text"
        : f.type?.split("/")[0] || "other";
function Thumb({ f }: { f: F }) {
  const k = kind(f);
  const link = useLink(f, k === "image" || k === "video");
  if ((k === "image" || k === "video") && (!link || link === "failed"))
    return <File />;
  if (f.id === "demo0")
    return (
      <span className="poster">
        Debate
        <br />
        Club
      </span>
    );
  if (k === "image")
    return <img className="thumb" src={link} alt="" loading="lazy" />;
  if (k === "video")
    return (
      <span className="movie">
        {f.demo ? (
          <img src="/demo/valley.jpg" alt="" />
        ) : (
          <video muted preload="metadata" src={link + "#t=0.1"} />
        )}
        <Play fill="white" size={14} />
      </span>
    );
  const doc = ext(f).startsWith("doc");
  return (
    <span className={"paper " + (k === "pdf" ? "red" : doc ? "blue" : "")}>
      <b>
        {doc ? "W" : k === "pdf" ? "PDF" : ext(f).slice(0, 4).toUpperCase()}
      </b>
    </span>
  );
}
function Viewer({ f }: { f: F }) {
  const [playing, set] = useState(false),
    [dims, dimension] = useState(""),
    [txt, write] = useState("");
  const k = kind(f),
    src = useLink(f);
  useEffect(() => {
    if (src && src !== "failed" && k === "text" && f.size < 1500000)
      fetch(src)
        .then((r) => r.text())
        .then(write)
        .catch(() => write("Preview unavailable"));
  }, [src]);
  if (!src || src === "failed")
    return (
      <div className="fallback">{src ? "Preview unavailable" : "Loading…"}</div>
    );
  return (
    <>
      <div className="media">
        {k === "video" ? (
          <>
            <video
              playsInline
              controls={playing}
              preload="metadata"
              poster={f.demo ? "/demo/valley.jpg" : undefined}
              src={src}
              onLoadedMetadata={(e) =>
                dimension(
                  e.currentTarget.videoWidth +
                    " × " +
                    e.currentTarget.videoHeight,
                )
              }
              onEnded={() => set(false)}
            />
            {!playing && (
              <button
                className="play"
                aria-label="Play video"
                onClick={(e) => {
                  set(true);
                  (e.currentTarget.previousElementSibling as HTMLVideoElement)
                    .play()
                    .catch(() => {});
                }}
              >
                <Play fill="white" size={26} />
              </button>
            )}
          </>
        ) : k === "image" ? (
          <img
            src={src}
            alt={f.name}
            onLoad={(e) =>
              dimension(
                e.currentTarget.naturalWidth +
                  " × " +
                  e.currentTarget.naturalHeight,
              )
            }
          />
        ) : k === "pdf" ? (
          <iframe title={f.name} src={src + "#toolbar=0"} />
        ) : k === "audio" ? (
          <audio controls src={src} />
        ) : k === "text" && f.size < 1500000 ? (
          <pre>{txt}</pre>
        ) : (
          <div className="fallback">
            <FileText size={44} />
            Download to view this file
          </div>
        )}
      </div>
      {dims && <span className="dimension">{dims}</span>}
    </>
  );
}
export default function Home() {
  return (
    <Login>
      {(archive, signOut) => (
        <Context.Provider value={archive}>
          <Browser key={archive.userId} archive={archive} signOut={signOut} />
        </Context.Provider>
      )}
    </Login>
  );
}
function Browser({
  archive,
  signOut,
}: {
  archive: Archive;
  signOut: () => Promise<void>;
}) {
  const recentKey = "sandiq-recent-" + archive.userId;
  const [data, save] = useState<State>({
      files: [],
      folders: ["Turon", "University", "Cinema", "Personal"],
    }),
    [loaded, ready] = useState(false),
    [view, V] = useState("All files"),
    [query, Q] = useState(""),
    [selected, S] = useState("demo2"),
    [grid, G] = useState(false),
    [sort, T] = useState("Default"),
    [filter, Filt] = useState("All types"),
    [open, O] = useState(""),
    [mobile, M] = useState(false),
    [recent, R] = useState<string[]>([]),
    [history, H] = useState(["All files"]),
    [pos, P] = useState(0),
    [msg, N] = useState(""),
    [busy, B] = useState(""),
    [drag, D] = useState(false),
    [modal, A] = useState(""),
    [value, W] = useState("");
  const [picked, pick] = useState<Set<string>>(() => new Set());
  const anchor = useRef("");
  const [page, setPage] = useState(0);
  const pane = useRef<HTMLElement>(null);
  function resetSelection() {
    pick(new Set());
    anchor.current = "";
    S("");
  }
  const upload = useRef<HTMLInputElement>(null),
    search = useRef<HTMLInputElement>(null),
    lock = useRef(false);
  const folder = data.folders.includes(view) ? view : "";
  useEffect(() => {
    archive
      .read()
      .then((s) => {
        save(s);
        ready(true);
        if (innerWidth < 950 || !s.files.some((x: F) => x.id === "demo2"))
          S("");
      })
      .catch((e) => N(e.message));
    try {
      R(JSON.parse(localStorage.getItem(recentKey) || "[]"));
    } catch {}
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") {
        if (document.querySelector("dialog")) return;
        O("");
        M(false);
        if (!document.querySelector(".popup")) resetSelection();
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  function go(v: string, index?: number) {
    resetSelection();
    setPage(0);
    V(v);
    Q("");
    Filt("All types");
    S("");
    O("");
    M(false);
    if (index === undefined) {
      H([...history.slice(0, pos + 1), v]);
      P(pos + 1);
    } else P(index);
  }
  function choose(x: F) {
    pick(new Set());
    anchor.current = x.id;
    S(x.id);
    O("");
    const ids = [x.id, ...recent.filter((i) => i !== x.id)].slice(0, 100);
    R(ids);
    try {
      localStorage.setItem(recentKey, JSON.stringify(ids));
    } catch {}
  }
  const files = data.files.filter(
    (x) =>
      (view === "Trash" ? x.trash : !x.trash) &&
      (folder
        ? x.folder === folder
        : view === "Starred"
          ? x.star
          : view === "Recent"
            ? recent.includes(x.id)
            : true) &&
      x.name.toLowerCase().includes(query.toLowerCase()) &&
      (filter === "All types" ||
        (filter === "Documents"
          ? !["image", "video", "audio"].includes(kind(x))
          : kind(x) === filter.slice(0, -1).toLowerCase())),
  );
  files.sort((a, b) =>
    sort === "Largest"
      ? b.size - a.size
      : sort === "Smallest"
        ? a.size - b.size
        : sort === "Name A–Z"
          ? a.name.localeCompare(b.name)
          : sort === "Name Z–A"
            ? b.name.localeCompare(a.name)
            : view === "Recent"
              ? recent.indexOf(a.id) - recent.indexOf(b.id)
              : 0,
  );
  const perPage = 100;
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(files.length / perPage) - 1),
  );
  const visible = files.slice(current * perPage, (current + 1) * perPage);
  const chosen = files.filter((x) => picked.has(x.id));
  const count = chosen.length;
  const allStarred = count > 0 && chosen.every((x) => x.star);
  function all() {
    if (!files.length) return;
    pick(new Set(files.map((x) => x.id)));
    anchor.current = files[0].id;
    S("");
    O("");
    M(false);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        modal ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== "a"
      )
        return;
      if (
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable],dialog")
      )
        return;
      if (!files.length) return;
      e.preventDefault();
      if (!e.repeat) all();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  useEffect(() => {
    pick(new Set());
    anchor.current = "";
    setPage(0);
    pane.current?.scrollTo(0, 0);
  }, [view, query, filter]);
  function selectFile(e: React.MouseEvent, x: F, checkbox = false) {
    const additive = e.ctrlKey || e.metaKey;
    if (!checkbox && !additive && !e.shiftKey && !count) {
      choose(x);
      return;
    }
    const next = new Set(picked);
    const start = files.findIndex((item) => item.id === anchor.current);
    if (e.shiftKey && start >= 0) {
      if (!additive) next.clear();
      const end = files.indexOf(x);
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++)
        next.add(files[i].id);
    } else {
      if (!count && additive && anchor.current === selected && selected)
        next.add(selected);
      if (next.has(x.id)) next.delete(x.id);
      else next.add(x.id);
      anchor.current = x.id;
    }
    S("");
    pick(next);
    O("");
  }
  async function bulk(op: string) {
    if (lock.current || !count) return;
    lock.current = true;
    B("Saving…");
    N("");
    O("");
    try {
      save(await archive.batch(op, new Set(chosen.map((x) => x.id)), value));
      resetSelection();
      A("");
    } catch (e: any) {
      N(e.message);
      A("");
    } finally {
      lock.current = false;
      B("");
    }
  }
  const f = files.find((x) => x.id === selected);
  const target = useRef({ id: "", folder: "", suffix: "" });
  const [renameError, setRenameError] = useState("");
  function renameFile(x: F) {
    if (x.trash || lock.current) return;
    const dot = x.name.lastIndexOf(".");
    const suffix = dot > 0 && dot < x.name.length - 1 ? x.name.slice(dot) : "";
    target.current = { id: x.id, folder: x.folder, suffix };
    ask("rename", x.name.slice(0, x.name.length - suffix.length));
  }
  function renameFolder(v: string) {
    target.current = { id: "", folder: v, suffix: "" };
    ask("renameFolder", v);
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key !== "F2" ||
        modal ||
        busy ||
        e.repeat ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest("input,textarea,select,[contenteditable],dialog")) return;
      const dir = el
        ?.closest("[data-directory]")
        ?.getAttribute("data-directory");
      const rowId = el?.closest("[data-file]")?.getAttribute("data-file");
      const currentFile =
        count === 1
          ? chosen[0]
          : count
            ? undefined
            : (files.find((x) => x.id === rowId) ?? f);
      if (dir) {
        e.preventDefault();
        renameFolder(dir);
      } else if (currentFile && !currentFile.trash) {
        e.preventDefault();
        renameFile(currentFile);
      } else if (!count && !currentFile && folder) {
        e.preventDefault();
        renameFolder(folder);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  useEffect(() => {
    if (modal.startsWith("rename")) {
      const field = document.querySelector<HTMLInputElement>("dialog input");
      field?.focus();
      field?.select();
    }
  }, [modal]);

  async function run(
    op: string,
    params: Record<string, string> = {},
    body?: globalThis.File,
  ) {
    const result = await archive.change(op, params, body, (n) =>
      B("Uploading " + body?.name + " · " + n + "%"),
    );
    save(result);
    return result;
  }
  async function download(x: F) {
    try {
      const a = document.createElement("a");
      a.href = await archive.link(x, true);
      a.download = x.name;
      a.rel = "noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      N("Download failed. Check your connection and try again.");
    }
  }
  async function act(op: string) {
    if (lock.current) return;
    lock.current = true;
    B("Saving…");
    O("");
    N("");
    try {
      const renaming = op.startsWith("rename");
      const suffix = op === "rename" ? target.current.suffix : "";
      let name = value.trim();
      if (
        renaming &&
        (!name ||
          name === "." ||
          name === ".." ||
          name.includes("/") ||
          name.includes("\\"))
      )
        throw Error("Enter a name without slashes.");
      if (suffix && !name.toLowerCase().endsWith(suffix.toLowerCase()))
        name += suffix;
      await run(op, {
        id: renaming ? target.current.id : f?.id || "",
        name,
        folder: renaming
          ? target.current.folder
          : op === "move"
            ? value
            : folder,
      });
      if (op === "rename") pick(new Set());
      if (["trash", "delete", "move", "clearDemo"].includes(op)) S("");
      if (op === "renameFolder" && view !== target.current.folder) {
        H(history.map((h) => (h === target.current.folder ? name : h)));
      } else if (["renameFolder", "removeFolder", "folder"].includes(op)) {
        const dest = op === "removeFolder" ? "All files" : value.trim();
        go(dest);
        H(["All files", dest]);
        P(1);
      }
      A("");
    } catch (e: any) {
      if (op.startsWith("rename")) {
        setRenameError(e.message);
        return;
      }
      N(e.message);
      A("");
    } finally {
      lock.current = false;
      B("");
    }
  }
  async function add(list: FileList) {
    if (lock.current || !list.length || !loaded) return;
    lock.current = true;
    N("");
    let last = "";
    try {
      for (const x of Array.from(list)) {
        B("Uploading " + x.name + "…");
        if (!x.size || x.size > 50 * 1024 * 1024)
          throw Error(x.name + " must be nonempty and at most 50 MB.");
        const s = await run("add", { name: x.name, folder }, x);
        last = s.files[0].id;
      }
    } catch (e: any) {
      N(e.message);
    } finally {
      if (last) {
        go(folder || "All files");
        S(last);
      }
      B("");
      lock.current = false;
    }
  }
  function ask(a: string, v = "") {
    O("");
    setRenameError("");
    W(v);
    A(a);
  }
  const toggle = (v: string) => O(open === v ? "" : v);
  const labels: Record<string, string> = {
    folder: "New folder",
    rename: "Rename file",
    renameFolder: "Rename folder",
    removeFolder: "Remove empty folder?",
    batchMove: "Move " + count + " selected",
    batchTrash: "Move " + count + " to trash?",
    move: "Move file",
    delete: "Delete permanently?",
    clearDemo: "Remove sample files?",
  };
  return (
    <main
      className={mobile ? "show" : ""}
      onDragOver={(e) => {
        e.preventDefault();
        D(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        D(false);
        add(e.dataTransfer.files);
      }}
    >
      {drag && (
        <div className="drop" onDragLeave={() => D(false)}>
          Drop files into {folder || "All files"}
        </div>
      )}
      {mobile && (
        <button
          aria-label="Close navigation"
          className="shade"
          onClick={() => M(false)}
        />
      )}
      {open && <div className="dismiss" onClick={() => O("")} />}
      <aside>
        <div className="logo">
          <img width="37" src="/favicon.svg" alt="" />
          Sandiq
        </div>
        {views.map((v, i) => {
          const Icon = icons[i];
          return (
            <button
              className={"nav " + (view === v ? "active" : "")}
              key={v}
              onClick={() => go(v)}
            >
              <Icon />
              {v}
            </button>
          );
        })}
        <div className="folders">
          Folders
          <button title="New folder" onClick={() => ask("folder")}>
            <Plus />
          </button>
        </div>
        <div className="tree">
          {data.folders.map((v) => (
            <div key={v} className="directory" data-directory={v}>
              <button
                className={"nav " + (view === v ? "active" : "")}
                onClick={() => go(v)}
              >
                <ChevronRight size={16} />
                <Folder />
                <span>{v}</span>
              </button>
              <button
                className="pencil"
                title="Rename folder (F2)"
                aria-label={"Rename folder " + v}
                onClick={() => renameFolder(v)}
              >
                <SquarePen size={16} />
              </button>
            </div>
          ))}
        </div>
        <button className="profile" onClick={() => toggle("profile")}>
          <b>MO</b>Muhammadjon
          <ChevronDown size={16} />
        </button>
        {open === "profile" && (
          <div className="popup profilemenu">
            <strong>Muhammadjon Ozodjonov</strong>
            <p>
              {data.files.filter((x) => !x.demo).length} uploaded files ·{" "}
              {size(data.files.reduce((n, x) => (x.demo ? n : n + x.size), 0))}
            </p>
            {data.files.some((x) => x.demo) && (
              <button onClick={() => ask("clearDemo")}>
                Remove sample files
              </button>
            )}
            <button
              onClick={() => {
                R([]);
                localStorage.removeItem(recentKey);
                O("");
              }}
            >
              Clear recent history
            </button>
            <button
              disabled={!!busy}
              onClick={() => {
                O("");
                signOut().catch(() => N("Sign-out failed. Please retry."));
              }}
            >
              Sign out
            </button>
          </div>
        )}
      </aside>
      <section>
        <header>
          <button
            className="hamb"
            aria-label="Navigation"
            onClick={() => M(true)}
          >
            <Menu />
          </button>
          <button
            className="back"
            title="Back"
            disabled={!pos}
            onClick={() => go(history[pos - 1], pos - 1)}
          >
            <ArrowLeft />
          </button>
          <button
            className="back"
            title="Forward"
            disabled={pos === history.length - 1}
            onClick={() => go(history[pos + 1], pos + 1)}
          >
            <ArrowRight />
          </button>
          <label className="search">
            <Search />
            <input
              ref={search}
              value={query}
              onChange={(e) => Q(e.target.value)}
              placeholder="Search files"
              aria-label="Search files"
            />
            {query ? (
              <button onClick={() => Q("")} aria-label="Clear search">
                <X />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </label>
          <input
            hidden
            type="file"
            multiple
            ref={upload}
            onChange={(e) => {
              if (e.target.files) add(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            disabled={!!busy || !loaded}
            className="primary"
            title="Upload files (50 MB each)"
            onClick={() => upload.current?.click()}
          >
            <Upload />
            Upload
          </button>
        </header>
        <div className="body">
          <article ref={pane}>
            <div className="bar">
              <h1>{view}</h1>
              {folder && (
                <div className="anchor">
                  <button
                    title="Folder options"
                    onClick={() => toggle("folder")}
                  >
                    <MoreHorizontal />
                  </button>
                  {open === "folder" && (
                    <div className="popup left">
                      <button onClick={() => renameFolder(folder)}>
                        Rename folder
                      </button>
                      <button onClick={() => ask("removeFolder")}>
                        Remove folder
                      </button>
                    </div>
                  )}
                </div>
              )}
              <div className="tools">
                {!count && files.length > 0 && (
                  <button
                    title="Select all files (Ctrl+A)"
                    aria-label="Select all files"
                    onClick={all}
                  >
                    <ListChecks />
                  </button>
                )}
                <button
                  title="List view"
                  className={!grid ? "active" : ""}
                  onClick={() => G(false)}
                >
                  <List />
                </button>
                <button
                  title="Grid view"
                  className={grid ? "active" : ""}
                  onClick={() => G(true)}
                >
                  <LayoutGrid />
                </button>
                <i />
                <button
                  className={filter !== "All types" ? "active" : ""}
                  title="Filter and sort"
                  onClick={() => toggle("filter")}
                >
                  <SlidersHorizontal />
                </button>
                {open === "filter" && (
                  <div className="popup">
                    {[
                      "Default",
                      "Name A–Z",
                      "Name Z–A",
                      "Largest",
                      "Smallest",
                      "All types",
                      "Images",
                      "Videos",
                      "Documents",
                    ].map((s, i) => (
                      <button
                        key={s}
                        onClick={() => {
                          i < 5 ? T(s) : Filt(s);
                          O("");
                        }}
                      >
                        {s}
                        {(sort === s || filter === s) && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {count > 0 && (
              <div className="batchbar">
                <button
                  title="Clear selection (Esc)"
                  aria-label="Clear selection"
                  onClick={resetSelection}
                >
                  <X size={17} />
                </button>
                <strong aria-live="polite">
                  {count.toLocaleString()} selected
                </strong>
                {count === 1 && !chosen[0].trash && (
                  <button onClick={() => renameFile(chosen[0])}>
                    <SquarePen size={17} />
                    Rename
                  </button>
                )}
                {count < files.length && (
                  <button onClick={all}>
                    Select all {files.length.toLocaleString()}
                  </button>
                )}
                {view === "Trash" ? (
                  <button disabled={!!busy} onClick={() => bulk("restore")}>
                    <RotateCcw size={17} />
                    Restore
                  </button>
                ) : (
                  <>
                    <button
                      disabled={!!busy}
                      onClick={() => bulk(allStarred ? "unstar" : "star")}
                    >
                      <Star size={17} />
                      {allStarred ? "Unstar" : "Star"}
                    </button>
                    <button
                      disabled={!!busy}
                      onClick={() => ask("batchMove", folder)}
                    >
                      <FolderInput size={17} />
                      Move
                    </button>
                    <button disabled={!!busy} onClick={() => ask("batchTrash")}>
                      <Trash2 size={17} />
                      Trash
                    </button>
                  </>
                )}
              </div>
            )}
            {files.length > perPage && (
              <div className="pager">
                <button
                  title="Previous page"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                >
                  <ArrowLeft size={16} />
                </button>
                {current * perPage + 1}–{current * perPage + visible.length} of{" "}
                {files.length.toLocaleString()}
                <button
                  title="Next page"
                  disabled={(current + 1) * perPage >= files.length}
                  onClick={() => setPage(current + 1)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            )}
            {!grid && (
              <div className="row head">
                <button
                  onClick={() =>
                    T(sort === "Name A–Z" ? "Name Z–A" : "Name A–Z")
                  }
                >
                  Name
                  {sort.startsWith("Name") ? (
                    sort === "Name A–Z" ? (
                      <ArrowUp />
                    ) : (
                      <ArrowDown />
                    )
                  ) : (
                    <ChevronDown />
                  )}
                </button>
                <span>Folder</span>
                <button
                  onClick={() => T(sort === "Largest" ? "Smallest" : "Largest")}
                >
                  Size
                  {sort === "Largest" ? (
                    <ArrowDown />
                  ) : sort === "Smallest" ? (
                    <ArrowUp />
                  ) : null}
                </button>
              </div>
            )}
            <div className={grid ? "grid" : "rows"}>
              {visible.map((x) => (
                <div key={x.id} className="entry" data-file={x.id}>
                  <button
                    aria-pressed={picked.has(x.id)}
                    className={
                      "row item " +
                      (x === f || picked.has(x.id) ? "active" : "")
                    }
                    onClick={(e) => selectFile(e, x)}
                  >
                    <span className="name">
                      <span className="icon">
                        <Thumb f={x} />
                        <span
                          title="Toggle selection"
                          className={
                            "tick " + (picked.has(x.id) ? "checked" : "")
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            selectFile(e, x, true);
                          }}
                        >
                          {picked.has(x.id) && <Check size={15} />}
                        </span>
                      </span>
                      <span>{x.name}</span>
                      {x.star && <Star size={13} fill="currentColor" />}
                    </span>
                    <span>{x.folder || "—"}</span>
                    <span>{size(x.size)}</span>
                  </button>
                  {!x.trash && !count && (
                    <button
                      title="Rename file (F2)"
                      aria-label={"Rename " + x.name}
                      className="pencil"
                      onClick={() => renameFile(x)}
                    >
                      <SquarePen size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {!files.length && (
              <div className="empty">
                <Folder size={36} />
                {!loaded
                  ? "Loading files…"
                  : query || filter !== "All types"
                    ? "No matching files"
                    : view === "Recent"
                      ? "Opened files will appear here"
                      : view === "Starred"
                        ? "Star a file to keep it here"
                        : view === "Trash"
                          ? "Trash is empty"
                          : "Drop files here or use Upload"}
              </div>
            )}
          </article>
          {f && (
            <aside className="preview">
              <div className="bar">
                <h2>Preview</h2>
                <button title="Close preview" onClick={() => S("")}>
                  <X />
                </button>
              </div>
              <div className="details">
                <Viewer key={f.id} f={f} />
                <div className="title">
                  <h3>{f.name}</h3>
                  {!f.trash && (
                    <button
                      title="Rename file (F2)"
                      onClick={() => renameFile(f)}
                    >
                      <SquarePen />
                    </button>
                  )}
                  <button title="Download" onClick={() => download(f)}>
                    <Download />
                  </button>
                  <button
                    title={f.star ? "Unstar" : "Star"}
                    onClick={() => act("star")}
                  >
                    <Star fill={f.star ? "#96efbf" : "none"} />
                  </button>
                  <button
                    title="File actions"
                    onClick={() => toggle("actions")}
                  >
                    <MoreHorizontal />
                  </button>
                  {open === "actions" && (
                    <div className="popup">
                      {!f.trash ? (
                        <>
                          <button onClick={() => renameFile(f)}>
                            <SquarePen />
                            Rename
                          </button>
                          <button onClick={() => ask("move", f.folder)}>
                            <FolderInput />
                            Move to…
                          </button>
                        </>
                      ) : (
                        <button onClick={() => ask("delete")}>
                          <Trash2 />
                          Delete forever
                        </button>
                      )}
                      <button onClick={() => act("trash")}>
                        {f.trash ? <RotateCcw /> : <Trash2 />}
                        {f.trash ? "Restore" : "Move to trash"}
                      </button>
                    </div>
                  )}
                </div>
                <dl>
                  <dt>Folder</dt>
                  <dd>{f.folder || "All files"}</dd>
                  <dt>Format</dt>
                  <dd>{ext(f).toUpperCase()}</dd>
                  <dt>Size</dt>
                  <dd>{size(f.size)}</dd>
                </dl>
                {f.demo && (
                  <button className="sample" onClick={() => ask("clearDemo")}>
                    Sample file · Remove samples
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      </section>
      {(busy || msg) && (
        <div role="status" className="toast">
          {busy || msg}
          {!busy && (
            <button onClick={() => N("")}>
              <X />
            </button>
          )}
        </div>
      )}
      {modal && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onCancel={() => A("")}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (modal === "batchMove") bulk("move");
              else if (modal === "batchTrash") bulk("trash");
              else act(modal);
            }}
          >
            <h2>{labels[modal]}</h2>
            {modal === "move" || modal === "batchMove" ? (
              <select value={value} onChange={(e) => W(e.target.value)}>
                <option value="">All files</option>
                {data.folders.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : ["folder", "rename", "renameFolder"].includes(modal) ? (
              <div className="namefield">
                <input
                  required
                  autoFocus
                  maxLength={240}
                  aria-label="Name"
                  placeholder="Name"
                  value={value}
                  onChange={(e) => {
                    setRenameError("");
                    W(e.target.value);
                  }}
                />
                {modal === "rename" && target.current.suffix && (
                  <span>{target.current.suffix}</span>
                )}
              </div>
            ) : (
              <p>
                {modal === "batchTrash"
                  ? "You can restore these files from Trash."
                  : modal === "clearDemo"
                    ? "This removes all demo items. Your uploads and folders will stay."
                    : modal === "delete"
                      ? f?.name + " will be permanently deleted."
                      : folder}
              </p>
            )}
            {renameError && <p role="alert">{renameError}</p>}
            <footer>
              <button type="button" onClick={() => A("")}>
                Cancel
              </button>
              <button className="primary" disabled={!!busy}>
                {modal === "batchTrash"
                  ? "Move to trash"
                  : modal === "folder"
                    ? "Create"
                    : modal === "delete"
                      ? "Delete"
                      : modal === "move" || modal === "batchMove"
                        ? "Move"
                        : modal.startsWith("rename")
                          ? "Save"
                          : "Remove"}
              </button>
            </footer>
          </form>
        </dialog>
      )}
    </main>
  );
}
