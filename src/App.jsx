import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CheckCheck,
  Circle,
  ListTodo,
  LoaderCircle,
  Plus,
  Server,
  Terminal,
  Trash2,
} from "lucide-react";
import { createTask, deleteTask, getTasks, updateTask } from "./api.js";
import "./App.css";

const PHASES = [
  { id: 1, name: "Linux + Networking + Git", tag: "foundation" },
  { id: 2, name: "Node.js + Nginx + VPS", tag: "backend" },
  { id: 3, name: "Docker + Compose", tag: "containers" },
  { id: 4, name: "GitHub Actions CI/CD", tag: "automation" },
  { id: 5, name: "AWS", tag: "cloud" },
  { id: 6, name: "Terraform", tag: "iac" },
  { id: 7, name: "Kubernetes", tag: "orchestration" },
  { id: 8, name: "Prometheus + Grafana + Loki", tag: "observability" },
  { id: 9, name: "DevSecOps", tag: "security" },
  { id: 10, name: "Advanced Production Architecture", tag: "architecture" },
];

const todayLabel = () =>
  new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  }).format(new Date());

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [input, setInput] = useState("");
  const [selectedPhase, setSelectedPhase] = useState(1);
  const [view, setView] = useState("today");
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [busyTaskIds, setBusyTaskIds] = useState(() => new Set());
  const [serverAvailable, setServerAvailable] = useState(false);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async () => {
    try {
      setTasks(await getTasks());
      setServerAvailable(true);
      setError("");
    } catch (loadError) {
      setServerAvailable(false);
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getTasks()
      .then((loadedTasks) => {
        if (!active) return;
        setTasks(loadedTasks);
        setServerAvailable(true);
        setError("");
      })
      .catch((loadError) => {
        if (!active) return;
        setServerAvailable(false);
        setError(loadError.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const phaseProgress = useMemo(
    () =>
      Object.fromEntries(
        PHASES.map((phase) => {
          const phaseTasks = tasks.filter((task) => task.phase === phase.id);
          return [
            phase.id,
            {
              total: phaseTasks.length,
              done: phaseTasks.filter((task) => task.done).length,
            },
          ];
        }),
      ),
    [tasks],
  );

  const overallDone = tasks.filter((task) => task.done).length;
  const visibleTasks = useMemo(() => {
    if (view === "today") return tasks.filter((task) => !task.done);
    if (view === "done") return tasks.filter((task) => task.done);
    return tasks.filter((task) => task.phase === view);
  }, [tasks, view]);

  const addTask = async (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || isAdding) return;

    setIsAdding(true);
    setError("");
    try {
      const task = await createTask({ text, phase: selectedPhase });
      setTasks((currentTasks) => [...currentTasks, task]);
      setInput("");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setIsAdding(false);
    }
  };

  const changeTask = async (task, changes) => {
    if (busyTaskIds.has(task.id)) return;
    setBusyTaskIds((currentIds) => new Set(currentIds).add(task.id));
    setError("");
    try {
      if ("done" in changes) {
        const updatedTask = await updateTask(task.id, changes);
        setTasks((currentTasks) =>
          currentTasks.map((item) => (item.id === task.id ? updatedTask : item)),
        );
      } else {
        await deleteTask(task.id);
        setTasks((currentTasks) => currentTasks.filter((item) => item.id !== task.id));
      }
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setBusyTaskIds((currentIds) => {
        const nextIds = new Set(currentIds);
        nextIds.delete(task.id);
        return nextIds;
      });
    }
  };

  const phaseOf = (id) => PHASES.find((phase) => phase.id === id);
  const selectedPhaseName = typeof view === "number" ? phaseOf(view)?.name : null;
  const completionRate = tasks.length ? Math.round((overallDone / tasks.length) * 100) : 0;
  const retryTasks = () => {
    setIsLoading(true);
    loadTasks();
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="devops.todo home">
          <span className="brand-icon"><Terminal size={19} /></span>
          <span>devops<span className="brand-dot">.</span>todo</span>
        </a>

        <div className="profile">
          <span className="profile-avatar">S</span>
          <div>
            <strong>Sohag&apos;s roadmap</strong>
            <span>DevOps learning journey</span>
          </div>
        </div>

        <section className="progress-card" aria-label="Overall progress">
          <div className="progress-heading">
            <span>OVERALL PROGRESS</span>
            <strong>{completionRate}%</strong>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-label="Overall task completion"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={completionRate}
          >
            <span style={{ width: `${completionRate}%` }} />
          </div>
          <p>{overallDone} of {tasks.length} tasks completed</p>
        </section>

        <nav className="navigation" aria-label="Task filters">
          <span className="nav-label">WORKSPACE</span>
          <button
            className={`nav-item ${view === "today" ? "active" : ""}`}
            onClick={() => setView("today")}
          >
            <CalendarDays size={17} />
            <span>My tasks</span>
            <span className="nav-count">{tasks.filter((task) => !task.done).length}</span>
          </button>
          <button
            className={`nav-item ${view === "done" ? "active" : ""}`}
            onClick={() => setView("done")}
          >
            <CheckCheck size={17} />
            <span>Completed</span>
          </button>

          <span className="nav-label phase-label">LEARNING ROADMAP</span>
          <div className="phase-list">
            {PHASES.map((phase) => {
              const progress = phaseProgress[phase.id];
              const percent = progress.total
                ? Math.round((progress.done / progress.total) * 100)
                : 0;
              return (
                <button
                  className={`phase-item ${view === phase.id ? "active" : ""}`}
                  key={phase.id}
                  onClick={() => setView(phase.id)}
                >
                  <span className="phase-number">{String(phase.id).padStart(2, "0")}</span>
                  <span className="phase-copy">
                    <span className="phase-name">{phase.name}</span>
                    {progress.total > 0 && (
                      <span className="phase-progress">
                        <span style={{ width: `${percent}%` }} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="sidebar-footer">
          <span className="online-indicator" />
          <span>Tasks sync with your server</span>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <span className="breadcrumb">Workspace <span>/</span> Tasks</span>
          <span className={`server-status ${serverAvailable ? "" : "disconnected"}`}>
            <Server size={14} /> {serverAvailable ? "API connected" : "API offline"}
          </span>
        </header>

        <section className="task-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">{selectedPhaseName ? "ROADMAP PHASE" : "YOUR WORKSPACE"}</span>
              <h1>
                {view === "today"
                  ? "My tasks"
                  : view === "done"
                    ? "Completed tasks"
                    : selectedPhaseName}
              </h1>
              <p>{todayLabel()} <span className="date-separator">·</span> Keep making progress, one task at a time.</p>
            </div>
            <div className="task-summary">
              <span className="summary-icon"><ListTodo size={18} /></span>
              <span><strong>{visibleTasks.length}</strong><small>{visibleTasks.length === 1 ? "task" : "tasks"} shown</small></span>
            </div>
          </div>

          <form className="add-task-form" onSubmit={addTask}>
            <label className="sr-only" htmlFor="task-input">New task</label>
            <input
              id="task-input"
              maxLength={200}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="What do you need to get done?"
              disabled={isLoading || isAdding}
            />
            <label className="sr-only" htmlFor="task-phase">Learning phase</label>
            <select
              id="task-phase"
              value={selectedPhase}
              onChange={(event) => setSelectedPhase(Number(event.target.value))}
              disabled={isLoading || isAdding}
            >
              {PHASES.map((phase) => (
                <option key={phase.id} value={phase.id}>Phase {phase.id}</option>
              ))}
            </select>
            <button className="add-button" type="submit" disabled={isLoading || isAdding || !input.trim()}>
              {isAdding ? <LoaderCircle className="spin" size={17} /> : <Plus size={17} />}
              <span>{isAdding ? "Adding" : "Add task"}</span>
            </button>
          </form>

          {error && (
            <div className="error-message" role="alert">
              <span>{error}</span>
              {!serverAvailable && <button onClick={retryTasks}>Try again</button>}
            </div>
          )}

          <div className="list-heading">
            <h2>{view === "today" ? "To do" : view === "done" ? "Finished" : "Phase tasks"}</h2>
            <span>{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"}</span>
          </div>

          <div className="task-list" aria-live="polite">
            {isLoading ? (
              <div className="loading-state"><LoaderCircle className="spin" size={22} /> Loading your tasks...</div>
            ) : visibleTasks.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon"><ListTodo size={23} /></span>
                <h3>{view === "today" ? "You’re all caught up" : "Nothing here yet"}</h3>
                <p>{view === "today" ? "Add a task above and keep your learning journey moving." : "Tasks for this view will show up here."}</p>
              </div>
            ) : (
              visibleTasks.map((task) => {
                const phase = phaseOf(task.phase);
                const isBusy = busyTaskIds.has(task.id);
                return (
                  <article className={`task-row ${task.done ? "is-done" : ""}`} key={task.id}>
                    <button
                      className={`complete-button ${task.done ? "completed" : ""}`}
                      onClick={() => changeTask(task, { done: !task.done })}
                      aria-label={task.done ? `Mark ${task.text} as incomplete` : `Complete ${task.text}`}
                      disabled={isBusy}
                    >
                      {isBusy ? <LoaderCircle className="spin" size={18} /> : task.done ? <Check size={17} /> : <Circle size={19} />}
                    </button>
                    <div className="task-copy">
                      <p>{task.text}</p>
                      {view !== phase?.id && phase && (
                        <span className="task-phase">P{phase.id} <span>·</span> {phase.tag}</span>
                      )}
                    </div>
                    <button
                      className="delete-button"
                      onClick={() => changeTask(task, { delete: true })}
                      aria-label={`Delete ${task.text}`}
                      disabled={isBusy}
                    >
                      <Trash2 size={16} />
                    </button>
                  </article>
                );
              })
            )}
          </div>

          <footer className="page-footer">
            <span>Small steps add up.</span>
            <span><span className="footer-dot" /> Progress is saved automatically</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
