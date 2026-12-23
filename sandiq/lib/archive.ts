import type { SupabaseClient } from "@supabase/supabase-js";
import defaults from "../app/defaults.json";
export type F = {
  name: string;
  id: string;
  size: number;
  folder: string;
  type?: string;
  demo?: string;
  star?: boolean;
  trash?: boolean;
  created?: number;
};
// purge: ids of deleted files whose stored copy may still need removing.
export type State = { files: F[]; folders: string[]; purge?: string[] };
type Config = { url: string; key: string };
export class Archive {
  get userId() {
    return this.uid;
  }
  private revision = -1;
  private state: State = { files: [], folders: [] };
  private storage;
  constructor(
    private db: SupabaseClient,
    private uid: string,
    private config: Config,
  ) {
    this.storage = db.storage.from("sandiq");
  }
  async read() {
    const { data, error } = await this.db
      .from("sandiq_archive")
      .select("revision,contents")
      .eq("owner_id", this.uid)
      .maybeSingle();
    if (error)
      throw Error(
        "Cannot load your archive. Check your connection and reload.",
      );
    if (!data) throw Error("This account has no access to Sandiq.");
    this.revision = data.revision;
    this.state = data.contents ?? structuredClone(defaults);
    void this.sweep();
    return this.state;
  }
  // Removes stored copies of deleted files. If this fails, the ids stay in the
  // archive and the next load tries again. Removing a missing file is harmless.
  private async sweep() {
    const state = this.state;
    const ids = state.purge ?? [];
    if (!ids.length) return;
    try {
      const { error } = await this.storage.remove(ids.map((x) => this.path(x)));
      // Saved with the next change.
      if (!error) state.purge = [];
    } catch {}
  }
  private path(id: string) {
    return this.uid + "/" + id;
  }
  async link(f: F, download = false) {
    if (f.demo) return "/demo/" + f.demo;
    const { data, error } = await this.storage.createSignedUrl(
      this.path(f.id),
      3600,
      download ? { download: f.name } : {},
    );
    if (error) throw Error("Cannot open this file.");
    return data.signedUrl;
  }
  private async upload(
    file: File,
    id: string,
    progress: (percent: number) => void,
  ) {
    const path = this.path(id);
    if (file.size <= 6 * 1024 * 1024) {
      const { error } = await this.storage.upload(path, file, {
        cacheControl: "0",
      });
      if (error) throw error;
      return;
    }
    const { Upload } = await import("tus-js-client");
    const session = (await this.db.auth.getSession()).data.session;
    if (!session) throw Error("Please sign in again.");
    await new Promise<void>((resolve, reject) => {
      const task = new Upload(file, {
        endpoint:
          this.config.url.replace(".supabase.co", ".storage.supabase.co") +
          "/storage/v1/upload/resumable",
        headers: {
          authorization: "Bearer " + session.access_token,
          apikey: this.config.key,
        },
        metadata: {
          bucketName: "sandiq",
          objectName: path,
          contentType: file.type || "application/octet-stream",
          cacheControl: "0",
        },
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 1000, 3000, 5000, 10000],
        uploadDataDuringCreation: true,
        storeFingerprintForResuming: false,
        onSuccess: () => resolve(),
        onError: () => reject(Error("Upload interrupted. Please retry.")),
        onProgress: (done, total) => progress(Math.round((100 * done) / total)),
      });
      task.start();
    });
  }
  async batch(op: string, ids: Set<string>, folder = "") {
    if (this.revision < 0 || !ids.size) throw Error("No files selected.");
    const s = structuredClone(this.state);
    if (op === "move" && folder && !s.folders.includes(folder))
      throw Error("Folder no longer exists.");
    let matched = 0;
    for (const f of s.files) {
      if (!ids.has(f.id)) continue;
      if (Boolean(f.trash) !== (op === "restore"))
        throw Error("Selection changed. Refresh the archive.");
      matched++;
      switch (op) {
        case "restore":
          f.trash = false;
          break;
        case "trash":
          f.trash = true;
          break;
        case "star":
          f.star = true;
          break;
        case "unstar":
          f.star = false;
          break;
        case "move":
          f.folder = folder;
          break;
        default:
          throw Error("Unsupported selection action");
      }
    }
    if (matched !== ids.size)
      throw Error("Selection changed. Refresh the archive.");
    await this.persist(s);
    return s;
  }
  async change(
    op: string,
    params: Record<string, string>,
    body?: File,
    progress: (n: number) => void = () => {},
  ) {
    if (this.revision < 0) throw Error("Load your archive first.");
    const s = structuredClone(this.state),
      { id, folder = "" } = params,
      name = params.name?.trim() || "";
    const f = s.files.find((x) => x.id === id);
    if (
      ["add", "folder", "rename", "renameFolder"].includes(op) &&
      (!name || name.length > 240)
    )
      throw Error("Use a name of 1–240 characters");
    if (folder && !s.folders.includes(folder))
      throw Error("Folder no longer exists. Refresh the page.");
    let uploaded = "";
    if (op === "add") {
      if (!body?.size || body.size > 50 * 1024 * 1024)
        throw Error("Choose a nonempty file up to 50 MB");
      uploaded = crypto.randomUUID();
      await this.upload(body, uploaded, progress);
      s.files.unshift({
        id: uploaded,
        name,
        folder,
        size: body.size,
        type: body.type,
        created: Date.now(),
      });
    } else if (op === "folder" || op === "renameFolder") {
      if (
        s.folders.some(
          (x) =>
            x.toLowerCase() === name.toLowerCase() &&
            (op === "folder" || x !== folder),
        ) ||
        ["All files", "Recent", "Starred", "Trash"].includes(name)
      )
        throw Error("Choose a different folder name");
      if (op === "folder") s.folders.push(name);
      else if (folder) {
        s.folders[s.folders.indexOf(folder)] = name;
        s.files.forEach((x) => {
          if (x.folder === folder) x.folder = name;
        });
      }
    } else if (op === "removeFolder" && folder) {
      if (s.files.some((x) => x.folder === folder))
        throw Error("Move all files out first, including trashed files.");
      s.folders = s.folders.filter((x) => x !== folder);
    } else if (op === "clearDemo") s.files = s.files.filter((x) => !x.demo);
    else if (!f) throw Error("File no longer exists");
    else if (op === "star") f.star = !f.star;
    else if (op === "trash") f.trash = !f.trash;
    else if (op === "delete" && f.trash) {
      s.files = s.files.filter((x) => x.id !== id);
      if (!f.demo) s.purge = [...(s.purge ?? []), f.id];
    } else if (op === "move") f.folder = folder;
    else if (op === "rename") f.name = name;
    else throw Error("Unknown operation");
    await this.persist(s, uploaded);
    if (op === "delete") await this.sweep();
    return s;
  }
  private async persist(s: State, uploaded = "") {
    const { data, error } = await this.db
      .from("sandiq_archive")
      .update({ contents: s, revision: this.revision + 1 })
      .eq("owner_id", this.uid)
      .eq("revision", this.revision)
      .select("revision")
      .maybeSingle();
    if (error)
      throw Error("Could not confirm the change. Refresh before trying again.");
    if (!data) {
      if (uploaded) await this.storage.remove([this.path(uploaded)]);
      throw Error("Archive changed elsewhere. Refresh and retry.");
    }
    this.revision = data.revision;
    this.state = s;
  }
}
