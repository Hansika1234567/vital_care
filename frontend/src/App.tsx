import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { io, Socket } from "socket.io-client";
import { motion } from "framer-motion";
import { useMutation, useQuery } from "@tanstack/react-query";

const API = import.meta.env.VITE_API_URL || "http://localhost:4000/api";
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:4000";

type View = "groups" | "questions" | "resources" | "leaderboard" | "search" | "notifications";
const NAV_ITEMS: View[] = ["groups", "questions", "resources", "leaderboard", "search", "notifications"];

const client = axios.create({ baseURL: API });
const token = localStorage.getItem("token");
if (token) client.defaults.headers.common.Authorization = `Bearer ${token}`;

function App() {
  const [view, setView] = useState<View>("groups");
  const [dark, setDark] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [selectedGroup, setSelectedGroup] = useState<string>("");
  const [query, setQuery] = useState("");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [authError, setAuthError] = useState("");
  const [health, setHealth] = useState<"checking" | "ok" | "down">("checking");
  const baseInput = "w-full rounded-xl border border-slate-700/70 bg-slate-900/80 px-4 py-2.5 text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none";
  const card = "rounded-2xl border border-slate-800/80 bg-slate-900/70 shadow-lg shadow-slate-950/30 backdrop-blur";

  const me = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await client.get("/auth/me")).data,
    retry: false
  });

  const groups = useQuery({
    queryKey: ["groups"],
    queryFn: async () => (await client.get("/groups")).data,
    enabled: !!me.data
  });

  const questions = useQuery({
    queryKey: ["questions", selectedGroup],
    queryFn: async () => (await client.get(`/questions?groupId=${selectedGroup}`)).data,
    enabled: !!selectedGroup
  });

  const resources = useQuery({
    queryKey: ["resources", selectedGroup],
    queryFn: async () => (await client.get(`/resources?groupId=${selectedGroup}`)).data,
    enabled: !!selectedGroup
  });

  const leaderboard = useQuery({
    queryKey: ["leaderboard", selectedGroup],
    queryFn: async () => (await client.get(`/leaderboard/${selectedGroup}`)).data,
    enabled: !!selectedGroup
  });

  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => (await client.get("/notifications")).data,
    enabled: !!me.data
  });

  const search = useQuery({
    queryKey: ["search", query],
    queryFn: async () => (await client.get(`/search?q=${encodeURIComponent(query)}`)).data,
    enabled: !!query && !!me.data
  });

  const login = useMutation({
    mutationFn: async (payload: Record<string, string>) => (await client.post(`/auth/${authMode}`, payload)).data,
    onSuccess: (data) => {
      setAuthError("");
      localStorage.setItem("token", data.token);
      client.defaults.headers.common.Authorization = `Bearer ${data.token}`;
      me.refetch();
      groups.refetch();
      const s = io(SOCKET_URL, { auth: { token: data.token } });
      s.emit("join_personal");
      setSocket(s);
    },
    onError: (err: any) => {
      const message = err?.response?.data?.error || "Authentication failed. Check credentials and try again.";
      setAuthError(message);
    }
  });

  const askQuestion = useMutation({
    mutationFn: async (payload: any) => (await client.post("/questions", payload)).data,
    onSuccess: () => questions.refetch()
  });

  const postResource = useMutation({
    mutationFn: async (payload: any) => (await client.post("/resources", payload)).data,
    onSuccess: () => resources.refetch()
  });

  const createGroup = useMutation({
    mutationFn: async (payload: any) => (await client.post("/groups", payload)).data,
    onSuccess: () => groups.refetch()
  });

  const joinGroup = useMutation({
    mutationFn: async (inviteCode: string) => (await client.post("/groups/join", { inviteCode })).data,
    onSuccess: () => groups.refetch()
  });

  const unread = useMemo(() => (notifications.data || []).filter((n: any) => !n.read).length, [notifications.data]);

  useEffect(() => {
    const msg = ((me.error as any)?.response?.data?.error as string) || "";
    if (/token/i.test(msg)) {
      localStorage.removeItem("token");
      delete client.defaults.headers.common.Authorization;
    }
  }, [me.error]);

  useEffect(() => {
    let mounted = true;
    const checkHealth = () => {
      client
        .get("/health")
        .then(() => {
          if (mounted) setHealth("ok");
        })
        .catch(() => {
          if (mounted) setHealth("down");
        });
    };
    checkHealth();
    const timer = window.setInterval(checkHealth, 5000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!me.data || socket) return;
    const stored = localStorage.getItem("token");
    if (!stored) return;
    const s = io(SOCKET_URL, { auth: { token: stored } });
    s.emit("join_personal");
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [me.data, socket]);

  useEffect(() => {
    if (!selectedGroup && groups.data?.length) setSelectedGroup(groups.data[0]._id);
  }, [groups.data, selectedGroup]);

  if (!me.data) {
    return (
      <div className={`min-h-screen ${dark ? "dark bg-slate-950" : "bg-slate-100"} relative flex items-center justify-center overflow-hidden p-4`}>
        <div className="pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-10 h-80 w-80 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className={`grid w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-800/80 bg-slate-950/80 shadow-2xl shadow-indigo-900/10 md:grid-cols-2`}>
          <section className="hidden bg-gradient-to-br from-indigo-600/90 via-violet-600/70 to-cyan-500/40 p-10 text-white md:block">
            <h2 className="text-4xl font-semibold leading-tight">Peer Classroom</h2>
            <p className="mt-4 text-sm text-indigo-50/90">Collaborate, ask, answer, and level up with your student community.</p>
            <div className="mt-10 space-y-3 text-sm">
              <div className="rounded-xl bg-white/15 p-3">Doubt solving with threads and votes</div>
              <div className="rounded-xl bg-white/15 p-3">Real-time group communication</div>
              <div className="rounded-xl bg-white/15 p-3">Leaderboard and reputation system</div>
            </div>
          </section>
          <section className="p-6 md:p-8">
          <h1 className="text-2xl font-bold mb-2 text-white">Welcome back</h1>
          <p className="text-sm text-slate-300 mb-5">Sign in to continue your study collaboration.</p>
          <div className="mb-4 rounded-xl border border-slate-700 p-2 text-xs text-slate-200">
            Backend:{" "}
            {health === "checking" ? "Checking..." : health === "ok" ? "Connected" : "Not reachable (check backend server on :4000)"}
          </div>
          {me.error && (
            <p className="mb-3 text-xs text-rose-500">
              Session check failed:{" "}
              {(() => {
                const msg = ((me.error as any)?.response?.data?.error as string) || "Unauthorized or backend issue";
                if (/token/i.test(msg)) return "Invalid old token removed. Please login again.";
                return msg;
              })()}
            </p>
          )}
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              login.mutate(Object.fromEntries(fd.entries()) as any);
            }}
          >
            {authMode === "signup" && <input name="name" placeholder="Name" className={baseInput} />}
            <input name="email" placeholder="Email" className={baseInput} />
            <input name="password" type="password" placeholder="Password" className={baseInput} />
            {authMode === "signup" && <input name="academicLevel" placeholder="Academic Level" className={baseInput} />}
            <button className="w-full rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 py-2.5 font-medium text-white transition hover:brightness-110">{authMode === "login" ? "Login" : "Sign Up"}</button>
            {authError && <p className="text-sm text-rose-500">{authError}</p>}
          </form>
          <button className="mt-3 text-indigo-400 text-sm" onClick={() => setAuthMode((m) => (m === "login" ? "signup" : "login"))}>
            Switch to {authMode === "login" ? "Sign Up" : "Login"}
          </button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={`${dark ? "dark bg-slate-950 text-slate-100" : "bg-slate-100 text-slate-900"} min-h-screen`}>
      <div className="flex">
        <aside className="hidden min-h-screen w-72 border-r border-slate-800/80 bg-slate-950/70 p-5 md:block">
          <h2 className="mb-6 text-xl font-semibold tracking-tight">Peer Classroom</h2>
          {NAV_ITEMS.map((v) => (
            <button key={v} onClick={() => setView(v)} className={`mb-2 w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${view === v ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-900/30" : "text-slate-300 hover:bg-slate-800/80"}`}>
              {v === "notifications" ? `Notifications (${unread})` : v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
          <button className="mt-4 rounded-xl border border-slate-700 px-3 py-2 text-sm text-indigo-300 hover:bg-slate-800/70" onClick={() => setDark((d) => !d)}>
            Toggle {dark ? "Light" : "Dark"} Mode
          </button>
          <div className="mt-6 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
            <div className="font-semibold text-slate-100">{me.data.name}</div>
            <div>{me.data.academicLevel}</div>
            <div className="mt-1 text-amber-300">Rep: {me.data.reputation}</div>
          </div>
        </aside>

        <main className="flex-1 space-y-5 p-4 md:p-8">
          <motion.div initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={`${card} p-4 md:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold">{view[0].toUpperCase() + view.slice(1)}</h1>
                <p className="text-sm text-slate-400">Active group: {selectedGroup ? "Connected" : "Not selected"}</p>
              </div>
              <div className="flex gap-2 text-xs">
                <span className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1">Rep {me.data.reputation}</span>
                <span className="rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1">{me.data.academicLevel}</span>
              </div>
            </div>
          </motion.div>

          {!selectedGroup && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              No active group selected. Create or join a group in `Groups` to unlock questions, resources, leaderboard, and chat.
            </div>
          )}

          {view === "groups" && (
            <section className="space-y-3">
              <form
                className={`${card} flex flex-col gap-2 p-4 md:flex-row`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  createGroup.mutate({ name: fd.get("name"), description: fd.get("description") });
                }}
              >
                <input name="name" placeholder="New group name" className={`${baseInput} flex-1`} />
                <input name="description" placeholder="Description" className={`${baseInput} flex-1`} />
                <button className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5 font-medium">Create</button>
              </form>
              <form
                className={`${card} flex flex-col gap-2 p-4 md:flex-row`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  joinGroup.mutate(String(fd.get("inviteCode")));
                }}
              >
                <input name="inviteCode" placeholder="Invite code" className={`${baseInput} md:w-72`} />
                <button className="rounded-xl bg-emerald-600 px-4 py-2.5 font-medium">Join</button>
              </form>
              <div className="grid md:grid-cols-2 gap-3">
                {(groups.data || []).map((g: any) => (
                  <div key={g._id} className={`${card} p-4`}>
                    <div className="font-semibold">{g.name}</div>
                    <div className="text-xs opacity-80 mt-1">{g.description || "No description added"}</div>
                    <div className="mt-3 inline-block rounded-full border border-slate-700 px-2 py-1 text-xs">Invite: {g.inviteCode}</div>
                    <button className="mt-3 block text-indigo-300 hover:text-indigo-200" onClick={() => setSelectedGroup(g._id)}>
                      Set Active Group
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {view === "questions" && (
            <section className="space-y-3">
              <form
                className={`${card} space-y-2 p-4`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  askQuestion.mutate({
                    groupId: selectedGroup,
                    title: fd.get("title"),
                    description: fd.get("description"),
                    tags: String(fd.get("tags") || "").split(",").map((x) => x.trim()).filter(Boolean)
                  });
                }}
              >
                <input name="title" placeholder="Doubt title" className={baseInput} />
                <textarea name="description" placeholder="Explain your doubt..." className={`${baseInput} h-28`} />
                <input name="tags" placeholder="tags e.g. math,calculus" className={baseInput} />
                <button className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4 py-2.5">Post Question</button>
              </form>
              {(questions.data || []).map((q: any) => (
                <div key={q._id} className={`${card} p-4`}>
                  <div className="font-semibold">{q.title}</div>
                  <div className="text-sm mt-1 opacity-90">{q.description}</div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">{(q.tags || []).map((tag: string) => <span key={tag} className="rounded-full border border-slate-700 px-2 py-1">{tag}</span>)}</div>
                </div>
              ))}
            </section>
          )}

          {view === "resources" && (
            <section className="space-y-3">
              <form
                className={`${card} grid gap-2 p-4 md:grid-cols-5`}
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  postResource.mutate({
                    groupId: selectedGroup,
                    title: fd.get("title"),
                    type: fd.get("type"),
                    url: fd.get("url"),
                    subject: fd.get("subject")
                  });
                }}
              >
                <input name="title" placeholder="Resource title" className={baseInput} />
                <select name="type" className={baseInput}>
                  <option value="note">Note</option>
                  <option value="pdf">PDF</option>
                  <option value="link">Link</option>
                </select>
                <input name="url" placeholder="URL" className={baseInput} />
                <input name="subject" placeholder="Subject" className={baseInput} />
                <button className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4">Share</button>
              </form>
              {(resources.data || []).map((r: any) => (
                <div key={r._id} className={`${card} p-4`}>
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-sm text-slate-300">{r.type} - {r.subject}</div>
                  <a className="text-indigo-400 text-sm" href={r.url} target="_blank" rel="noreferrer">
                    {r.url}
                  </a>
                </div>
              ))}
            </section>
          )}

          {view === "leaderboard" && (
            <section className="space-y-2">
              {(leaderboard.data || []).map((u: any, idx: number) => (
                <div key={u._id} className={`${card} flex items-center justify-between p-4`}>
                  <div>
                    <div className="font-medium">#{idx + 1} {u.name}</div>
                    <div className="text-xs opacity-80">{(u.badges || []).join(" | ") || "No badges yet"}</div>
                  </div>
                  <div className="rounded-full bg-amber-500/20 px-3 py-1 text-amber-300">{u.reputation} pts</div>
                </div>
              ))}
            </section>
          )}

          {view === "search" && (
            <section className="space-y-3">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search questions/resources/discussions..." className={baseInput} />
              <div className="grid md:grid-cols-3 gap-2 text-sm">
                <div className={`${card} p-3`}>
                  <h3 className="font-semibold mb-2">Questions</h3>
                  {(search.data?.questions || []).map((x: any) => <div key={x._id}>{x.title}</div>)}
                </div>
                <div className={`${card} p-3`}>
                  <h3 className="font-semibold mb-2">Resources</h3>
                  {(search.data?.resources || []).map((x: any) => <div key={x._id}>{x.title}</div>)}
                </div>
                <div className={`${card} p-3`}>
                  <h3 className="font-semibold mb-2">Discussions</h3>
                  {(search.data?.discussions || []).map((x: any) => <div key={x._id}>{x.body}</div>)}
                </div>
              </div>
            </section>
          )}

          {view === "notifications" && (
            <section className="space-y-2">
              {(notifications.data || []).map((n: any) => (
                <div key={n._id} className={`rounded-xl p-3 border ${n.read ? "bg-slate-900/70 border-slate-800" : "bg-indigo-900/30 border-indigo-500"}`}>
                  {n.text}
                </div>
              ))}
            </section>
          )}

          {selectedGroup && (
            <section className={`${card} p-4`}>
              <h3 className="font-semibold mb-2">Real-time Group Chat</h3>
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  if (!socket) return;
                  socket.emit("join_group", selectedGroup);
                  socket.emit("send_message", { groupId: selectedGroup, body: fd.get("message"), mentions: [] });
                  e.currentTarget.reset();
                }}
              >
                <input name="message" placeholder="Type message with @mentions..." className={`${baseInput} flex-1`} />
                <button className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-4">Send</button>
              </form>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;

