import { reprice } from "./domain/reprice";
import Bulletin from "./components/Bulletin";
import { commitSheet } from "./domain/bulletin";
import { api } from "./cloud/client";
import {
  lazy,
  Suspense,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  Routes,
  Route,
  NavLink,
  Link,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  Building2,
  Layers3,
  CalendarDays,
  Ruler,
  Wallet,
  ShoppingCart,
  FileText,
  Users,
  Settings as SettingsIcon,
  Menu,
  X,
  LogOut,
  Search,
  MessageSquare,
  ChevronDown,
} from "lucide-react";
import { AppContext } from "./app-context";
import { type State, type Row, type Kind, kinds } from "./domain/models";
import { can as check, workStatus } from "./domain/rules";
import { saveRecord, deleteRecord, duplicateRecord } from "./domain/actions";
import { repository } from "./repositories/local";
import {
  demoMode,
  cloudUserId,
  cloudRepository,
  cloudAction,
  logoutCloud,
} from "./cloud/client";
const storage = demoMode ? repository : cloudRepository;
import { blanks } from "./components/Fields";
import Editor from "./components/Editor";
const Assistant = lazy(() => import("./pages/Assistant"));
const Dashboard = lazy(() => import("./pages/Dashboard")),
  Records = lazy(() => import("./pages/Records")),
  Schedule = lazy(() => import("./pages/work-schedule")),
  Work = lazy(() => import("./pages/Work")),
  Reports = lazy(() => import("./pages/Reports")),
  Settings = lazy(() => import("./pages/Settings")),
  Budgets = lazy(() => import("./pages/Budgets")),
  ImportBudget = lazy(() => import("./pages/ImportBudget")),
  Diary = lazy(() => import("./pages/Diary")),
  Suppliers = lazy(() => import("./pages/Suppliers"));
import WorksHub from "./pages/WorksHub";
const nav = [
  ["/", "Assistente", MessageSquare],
  ["/visao-geral", "Visão geral", LayoutDashboard],
  ["/obras", "Obras", Building2],
  ["/relatorios", "Relatórios", FileText],
  ["/usuarios", "Usuários e permissões", Users],
  ["/configuracoes", "Configurações", SettingsIcon],
] as const;
export default function App() {
  const [state, setState] = useState<State | null>(null),
    [fatal, setFatal] = useState(""),
    [userId, setUserId] = useState(
      demoMode ? localStorage.getItem("rocha-session") || "" : cloudUserId,
    ),
    [editor, setEditor] = useState<{ kind: Kind; row: Row } | null>(null),
    [toast, setToast] = useState(""),
    [workId, setWorkId] = useState(""),
    [client, setClient] = useState(""),
    [situation, setSituation] = useState(""),
    [mobile, setMobile] = useState(false),
    [query, setQuery] = useState("");
  const navigate = useNavigate(),
    location = useLocation();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((s: string) => {
    setToast(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 6000);
  }, []);
  useEffect(() => {
    storage
      .load()
      .then(async (s) => {
        if (demoMode) await repository.save(s);
        setState(s);
      })
      .catch((e) =>
        setFatal("Não foi possível carregar o ambiente. " + e.message),
      );
  }, []);
  useEffect(() => {
    setMobile(false);
    setQuery("");
  }, [location.pathname]);
  const close = useCallback(() => setEditor(null), []);
  if (fatal)
    return (
      <div className="loading">
        <h1>Não foi possível iniciar</h1>
        <p>{fatal}</p>
        <button onClick={() => window.location.reload()}>
          Tentar novamente
        </button>
      </div>
    );
  if (!state) return <div className="loading">Preparando seu ambiente…</div>;
  const user = state.users.find((u) => u.id === userId && u.status === "Ativo");
  async function replace(next: State) {
    await storage.save(next);
    const persisted = await storage.load();
    setState(persisted);
    for (const kind of ["budgets", "services"] as const) {
      const added = next[kind].filter(
        (r) => !state![kind].some((old) => old.id === r.id),
      );
      if (
        added.some((r) => !persisted[kind].some((saved) => saved.id === r.id))
      )
        throw Error(
          "A confirmação de gravação não foi encontrada. Atualize a página e confira a obra antes de repetir a importação.",
        );
    }
  }
  function login(id: string) {
    localStorage.setItem("rocha-session", id);
    setUserId(id);
  }
  function logout() {
    if (!demoMode) {
      void logoutCloud();
      return;
    }
    localStorage.removeItem("rocha-session");
    setUserId("");
    navigate("/");
  }
  if (!user)
    return demoMode ? (
      <Login users={state.users} login={login} />
    ) : (
      <div className="loading">
        <p>Seu perfil ainda não está autorizado. Contate o administrador.</p>
        <button onClick={() => void logoutCloud()}>Sair</button>
      </div>
    );
  const can = (p: string) => check(user, p);
  const assigned = String(user.workIds || "")
    .split(",")
    .filter(Boolean);
  const eligible = state.works.filter((w) =>
    assigned.length ? assigned.includes(w.id) : user.role !== "Cliente",
  );
  const selected = location.pathname.startsWith("/obras/")
    ? eligible
    : eligible.filter(
        (w) =>
          (location.pathname === "/" || !workId || w.id === workId) &&
          (location.pathname === "/" || !client || w.client === client) &&
          (location.pathname === "/" ||
            !situation ||
            workStatus(w, state) === situation),
      );
  const ids = new Set(selected.map((w) => w.id));
  const allowed = {
    ...state,
    works: selected,
    stock: (state.stock || []).filter((r) => ids.has(String(r.workId))),
    budgets: state.budgets.filter((r) => ids.has(String(r.workId))),
    diaries: state.diaries.filter((r) => ids.has(String(r.workId))),
    quotations: user.role === "Cliente" ? [] : state.quotations,
    users: can("users.edit") ? state.users : [user],
    services: state.services.filter((r) => ids.has(String(r.workId))),
    measurements: state.measurements.filter((r) => ids.has(String(r.workId))),
    invoices: state.invoices.filter((r) => ids.has(String(r.workId))),
    entries: state.entries.filter((r) => ids.has(String(r.workId))),
    purchases: state.purchases.filter((r) => ids.has(String(r.workId))),
    history: state.history.filter((r) => ids.has(String(r.workId))),
  };
  async function save(kind: Kind, row: Row) {
    if (demoMode) await replace(saveRecord(state!, kind, row, user!));
    else setState(await cloudAction("save", kind, row));
    notify("Registro salvo com sucesso.");
  }
  const open = (kind: Kind, row?: Row) => {
    if (!can(kind + (row?.id ? ".edit" : ".create"))) {
      notify("Seu perfil não permite esta ação.");
      return;
    }
    setEditor({ kind, row: { ...blanks(kind, allowed, workId), ...row } });
  };
  const remove = (kind: Kind, row: Row) => {
    if (
      !confirm(
        kind === "works"
          ? `Excluir “${row.name}” e todos os seus serviços, medições, compras e lançamentos? Esta ação não pode ser desfeita.`
          : `Excluir “${row.name}”?`,
      )
    )
      return;
    try {
      const operation = demoMode
        ? replace(deleteRecord(state, kind, row, user))
        : cloudAction("delete", kind, row).then(setState);
      operation
        .then(() => notify("Registro excluído."))
        .catch((e) => notify(e.message));
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const duplicate = (kind: Kind, row: Row) => {
    try {
      (demoMode
        ? replace(duplicateRecord(state, kind, row, user))
        : cloudAction("duplicate", kind, row).then(setState)
      )
        .then(() => notify("Modelo duplicado sem medições ou movimentações."))
        .catch((e) => notify(e.message));
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const result = query
    ? eligible.filter((w) =>
        `${w.name} ${w.client}`.toLowerCase().includes(query.toLowerCase()),
      )
    : [];
  return (
    <AppContext.Provider
      value={{
        state,
        allowed,
        user,
        workId,
        setWorkId: (v) => {
          setWorkId(v);
          setClient("");
          setSituation("");
        },
        open,
        remove,
        executeDelete: async (kind, row) => {
          if (demoMode) await replace(deleteRecord(state, kind, row, user));
          else setState(await cloudAction("delete", kind, row));
        },
        duplicate,
        documentAction: async (data) => {
          setState(
            (await api({ operation: "documents", kind: "works", ...data }))
              .state,
          );
        },
        adjust: async (adjustment) => {
          if (demoMode) await replace(reprice(state, adjustment, user));
          else
            setState(
              (
                await api({
                  operation: "adjust",
                  kind: "services",
                  adjustment,
                })
              ).state,
            );
          notify("Alterações salvas.");
        },
        save,
        notify,
        can,
        replace,
      }}
    >
      <div
        className={
          location.pathname === "/" ? "app-shell assistant-page" : "app-shell"
        }
      >
        <aside className={`sidebar ${mobile ? "show" : ""}`}>
          <div className="brand">
            <img src="/logo.png" alt="Rocha Engenharia" />
            <button
              aria-label="Fechar menu"
              className="mobile-only icon-btn"
              onClick={() => setMobile(false)}
            >
              <X />
            </button>
          </div>
          <div className="workspace-label">
            GESTÃO DE OBRAS <span>{demoMode ? "DEMO" : "ONLINE"}</span>
          </div>
          <nav>
            {nav.map(([path, label, Icon]) => (
              <NavLink end={path === "/"} to={path} key={path}>
                <Icon size={19} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="avatar">CR</div>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
            <button aria-label="Sair" className="icon-btn" onClick={logout}>
              <LogOut size={18} />
            </button>
          </div>
        </aside>
        {mobile && (
          <button
            className="scrim"
            aria-label="Fechar menu"
            onClick={() => setMobile(false)}
          />
        )}
        <div className="main-shell">
          <header className="topbar">
            <button
              aria-label="Abrir menu"
              className="mobile-only icon-btn"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <div className="breadcrumb">
              Rocha Engenharia <span>/</span> <strong>Gestão de obras</strong>
            </div>
            {location.pathname !== "/" && (
              <div className="global-search">
                <Search size={16} />
                <input
                  aria-label="Buscar obras"
                  placeholder="Buscar obras…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <div className="search-results">
                    {result.length ? (
                      result.map((w) => (
                        <Link to={"/obras/" + w.id} key={w.id}>
                          {w.name}
                          <small>{w.client}</small>
                        </Link>
                      ))
                    ) : (
                      <p>Nenhuma obra encontrada.</p>
                    )}
                  </div>
                )}
              </div>
            )}
            <span className="demo-pill">
              {demoMode ? "Ambiente demonstrativo" : "Banco centralizado"}
            </span>
          </header>
          {location.pathname !== "/" &&
            !location.pathname.startsWith("/obras/") && (
              <div className="filterbar">
                <label>
                  <Building2 size={16} />
                  <select
                    aria-label="Selecionar obra"
                    value={workId}
                    onChange={(e) => setWorkId(e.target.value)}
                  >
                    <option value="">Todas as obras</option>
                    {eligible.map((w) => (
                      <option value={w.id} key={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} />
                </label>
                <select
                  aria-label="Filtrar cliente"
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                >
                  <option value="">Todos os clientes</option>
                  {[...new Set(eligible.map((w) => String(w.client)))].map(
                    (c) => (
                      <option key={c}>{c}</option>
                    ),
                  )}
                </select>
                <select
                  aria-label="Filtrar situação das obras"
                  value={situation}
                  onChange={(e) => setSituation(e.target.value)}
                >
                  <option value="">Todas as situações</option>
                  {[...new Set(eligible.map((w) => workStatus(w, state)))].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
                {demoMode && (
                  <div className="profile-switch">
                    <label>
                      Testar perfil{" "}
                      <select
                        aria-label="Testar perfil demonstrativo"
                        value={userId}
                        onChange={(e) => {
                          login(e.target.value);
                          setWorkId("");
                          setClient("");
                          setSituation("");
                          notify("Perfil demonstrativo alterado.");
                        }}
                      >
                        {state.users
                          .filter((u) => u.status === "Ativo")
                          .map((u) => (
                            <option value={u.id} key={u.id}>
                              {u.role} • {u.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            )}
          <main
            id="main-content"
            className={location.pathname === "/" ? "chat-main" : ""}
          >
            <Suspense fallback={<p>Carregando módulo…</p>}>
              <Routes>
                <Route
                  path="/almoxarifado"
                  element={<Records kind="stock" />}
                />
                <Route path="/" element={<Assistant />} />
                <Route path="/visao-geral" element={<Dashboard />} />
                <Route path="/orcamentos" element={<Budgets />} />
                <Route path="/orcamentos/:id" element={<Budgets />} />
                <Route path="/importar" element={<ImportBudget />} />
                <Route path="/diario" element={<Diary />} />
                <Route path="/fornecedores" element={<Suppliers />} />
                <Route path="/obras" element={<WorksHub />} />
                <Route path="/obras/:id" element={<Work />} />
                <Route path="/servicos" element={<Records kind="services" />} />
                <Route path="/cronograma" element={<Schedule />} />
                <Route
                  path="/medicoes"
                  element={<Records kind="measurements" />}
                />
                <Route
                  path="/faturamentos"
                  element={<Records kind="invoices" />}
                />
                <Route
                  path="/financeiro"
                  element={<Records kind="entries" />}
                />
                <Route path="/compras" element={<Records kind="purchases" />} />
                <Route path="/usuarios" element={<Records kind="users" />} />
                <Route path="/contatos" element={<Records kind="contacts" />} />
                <Route path="/relatorios" element={<Reports />} />
                <Route path="/configuracoes" element={<Settings />} />
                <Route
                  path="*"
                  element={
                    <>
                      <h1>Página não encontrada</h1>
                      <Link to="/">Voltar à visão geral</Link>
                    </>
                  }
                />
              </Routes>
            </Suspense>
            {location.pathname !== "/" && (
              <footer className="demo-footer">
                {demoMode
                  ? "Demonstração: dados locais neste navegador."
                  : "Dados centralizados no Supabase. Alterações exigem conexão. Atualize para consultar mudanças de outros usuários."}
              </footer>
            )}
          </main>
        </div>
      </div>
      {editor?.kind === "measurements" &&
      (!editor.row.id || editor.row.sheetId) ? (
        <Bulletin
          row={editor.row}
          close={close}
          save={async (sheet) => {
            if (demoMode) await replace(commitSheet(state, sheet, user));
            else setState((await api({ operation: "bulletin", sheet })).state);
            notify("Boletim salvo.");
          }}
        />
      ) : (
        editor && (
          <Editor
            kind={editor.kind}
            row={editor.row}
            state={allowed}
            save={(r) => save(editor.kind, r)}
            close={close}
          />
        )
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button
            className="icon-btn"
            aria-label="Fechar aviso"
            onClick={() => setToast("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
function Login({
  users,
  login,
}: {
  users: Row[];
  login: (id: string) => void;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState("");
  return (
    <div className="login-shell">
      <section className="login-story">
        <div className="story-top">
          ROCHA ENGENHARIA <span>GESTÃO DE OBRAS</span>
        </div>
        <div className="story-art">
          <div />
          <div />
          <div />
        </div>
        <div className="login-copy">
          <div className="eyebrow">PRECISÃO EM CADA ETAPA</div>
          <h1>
            Grandes obras.
            <br />
            Controle nos detalhes.
          </h1>
          <p>
            Do primeiro serviço à entrega. Acompanhe prazos, evolução e
            resultados com a clareza que sua obra precisa.
          </p>
        </div>
        <small>Planejar. Acompanhar. Construir.</small>
      </section>
      <section className="login-area">
        <form
          className="login-card"
          onSubmit={(e) => {
            e.preventDefault();
            const u = users.find(
              (u) =>
                String(u.email).toLowerCase() === email.toLowerCase() &&
                u.password === password &&
                u.status === "Ativo",
            );
            if (u) login(u.id);
            else setError("Confira o e-mail e a senha demonstrativa.");
          }}
        >
          <img className="login-logo" src="/logo.png" alt="Rocha Engenharia" />
          <h2>Bem-vindo ao seu escritório.</h2>
          <p>Acesse o painel de acompanhamento das obras.</p>
          <label>
            E-mail
            <input
              required
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            Senha
            <input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="primary full">Entrar no sistema</button>
          <div className="demo-access">
            <strong>ACESSO DEMONSTRATIVO</strong>
            <p>
              admin@rochaengenharia.demo
              <br />
              Senha: Rocha@2026
            </p>
            <button
              type="button"
              onClick={() => {
                setEmail("admin@rochaengenharia.demo");
                setPassword("Rocha@2026");
              }}
            >
              Preencher acesso demonstrativo
            </button>
          </div>
          <small className="muted">
            Login simulado, sem autenticação segura. Dados locais, sem
            sincronização entre dispositivos.
          </small>
        </form>
      </section>
    </div>
  );
}
