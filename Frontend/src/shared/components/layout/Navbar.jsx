import React, { useState, useRef, useEffect } from "react";
import {
  Search,
  ChevronDown,
  Menu,
  FolderKanban,
  CheckSquare,
  Loader2,
} from "lucide-react";
import { useAuth } from "../../../features/auth/hooks/useAuth.js";
import { NotificationDropdown } from "../../../features/notifications/components/NotificationDropdown.jsx";
import { dashboardService } from "../../../features/dashboard/services/dashboard.service.js";
import { useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import { ROUTES } from "../../constants/routes.js";
import { Avatar } from "../ui/Avatar.jsx";
import { openTaskOverview } from "../../../features/tasks/store/taskSlice.js";

const ROLE_BADGE_STYLES = {
  admin: "bg-purple-50 text-purple-700",
  manager: "bg-indigo-50 text-indigo-700",
  member: "bg-slate-100 text-slate-600",
};

/**
 * Shared Layout Component: Navbar
 * Layer: shared/components/layout/
 * Responsibility: Top navigation header with scoped global search bar, hamburger toggle,
 * interactive notification bell + logs dropdown, and profile dropdown.
 */
export const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState({
    projects: [],
    tasks: [],
    users: [],
  });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const profileMenuRef = useRef(null);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    if (!isProfileOpen) return;

    const handleClickOutside = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setIsProfileOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsProfileOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleClickOutside, true);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handleClickOutside, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileOpen]);

  // Scoped Global Search (only returns projects/tasks/records authorized for current user)
  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setSearchResults({ projects: [], tasks: [], users: [] });
      setIsSearchOpen(false);
      return;
    }

    let cancelled = false;
    setIsSearching(true);
    setIsSearchOpen(true);

    const timer = setTimeout(async () => {
      try {
        const res = await dashboardService.searchWorkspace(
          trimmed,
          "accessible",
        );
        if (!cancelled) {
          setSearchResults({
            projects: Array.isArray(res?.projects) ? res.projects : [],
            tasks: Array.isArray(res?.tasks) ? res.tasks : [],
            users: Array.isArray(res?.users) ? res.users : [],
          });
        }
      } catch {
        if (!cancelled) {
          setSearchResults({ projects: [], tasks: [], users: [] });
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search]);

  useEffect(() => {
    if (!isSearchOpen) return;

    const handleOutsideSearch = (event) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target)
      ) {
        setIsSearchOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsSearchOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideSearch, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsideSearch, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSearchOpen]);

  const hasAnyResult =
    searchResults.projects.length > 0 ||
    searchResults.tasks.length > 0 ||
    searchResults.users.length > 0;

  return (
    <header className="h-20 bg-white px-4 md:px-5 flex items-center justify-between sticky top-0 z-30 border-b border-slate-100/80">
      {/* Left: Mobile hamburger menu & logo */}
      <div className="flex items-center gap-2.5 sm:gap-3 lg:hidden">
        <button
          onClick={onToggleSidebar}
          className="p-1.5 -ml-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors focus:outline-none"
          title="Toggle Navigation Menu"
          aria-label="Toggle navigation menu"
        >
          <Menu size={22} strokeWidth={2.2} />
        </button>

        <img
          src="/CloudAgentra_logo.png"
          alt="ZYRA"
          className="w-9 h-9 object-contain drop-shadow-sm cursor-pointer transition-transform hover:scale-105"
          onClick={() => navigate(ROUTES.DASHBOARD)}
        />
        <span className="font-extrabold text-slate-900 text-lg tracking-tight hidden sm:inline-block">
          Zyra
        </span>
      </div>

      {/* Center: Scoped Global Search */}
      <div className="flex-1 max-w-md mx-2 sm:mx-4" ref={searchContainerRef}>
        <div className="relative">
          <input
            type="text"
            placeholder="Search your projects, tasks, or team..."
            value={search}
            onFocus={() => search.trim() && setIsSearchOpen(true)}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-5 pr-11 py-2.5 bg-[#F4F7FB] text-xs font-medium text-slate-800 rounded-full border border-transparent focus:border-indigo-300 focus:bg-white focus:outline-none transition-all placeholder:text-slate-400"
          />
          <button
            type="button"
            aria-label="Search"
            onClick={() => search.trim() && setIsSearchOpen(true)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-indigo-600 transition-colors"
          >
            {isSearching ? (
              <Loader2 size={16} className="animate-spin text-primary" />
            ) : (
              <Search size={18} />
            )}
          </button>

          {isSearchOpen && search.trim() && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 max-h-96 overflow-y-auto">
              {isSearching && !hasAnyResult ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  Searching your authorized workspace...
                </div>
              ) : !hasAnyResult ? (
                <div className="px-4 py-6 text-center text-xs text-slate-400">
                  No matching projects, tasks, or colleagues found in your
                  workspace.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {searchResults.projects.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Projects
                      </p>
                      {searchResults.projects.map((p) => (
                        <button
                          key={p.id || p._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            navigate(ROUTES.PROJECT_DETAILS(p.id || p._id));
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer"
                        >
                          <FolderKanban
                            size={14}
                            className="text-primary shrink-0"
                          />
                          <span className="font-semibold text-slate-800 truncate">
                            {p.name}
                          </span>
                          <span className="ml-auto text-[10px] text-slate-400 shrink-0">
                            {p.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.tasks.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Tasks
                      </p>
                      {searchResults.tasks.map((t) => (
                        <button
                          key={t.id || t._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            dispatch(openTaskOverview(t.id || t._id));
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer"
                        >
                          <CheckSquare
                            size={14}
                            className="text-emerald-600 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">
                              {t.title}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {t.projectName}
                            </p>
                          </div>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {t.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.users.length > 0 && (
                    <div className="py-1.5">
                      <p className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Team
                      </p>
                      {searchResults.users.map((u) => (
                        <button
                          key={u.id || u._id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setSearch("");
                            navigate(ROUTES.TEAM);
                          }}
                          className="w-full text-left px-4 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-xs cursor-pointer"
                        >
                          <Avatar src={u.avatar} name={u.name} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800 truncate">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {u.jobTitle || u.department || u.email}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Notifications & User Profile */}
      <div className="flex items-center gap-5">
        <NotificationDropdown onOpen={() => setIsProfileOpen(false)} />

        <div className="relative" ref={profileMenuRef}>
          <button
            type="button"
            onClick={() => setIsProfileOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isProfileOpen}
            className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-50 transition-colors focus:outline-none"
          >
            <Avatar
              src={user?.avatar}
              name={user?.name}
              email={user?.email}
              size="sm"
              className="ring-2 ring-slate-100"
            />
            <div className="hidden sm:flex flex-col items-start text-left min-w-0">
              <span className="text-xs font-semibold text-slate-800 leading-tight max-w-32.5 truncate">
                {user?.name || "Team Member"}
              </span>
              <span
                className={`mt-0.5 text-[10px] font-semibold capitalize px-1.5 py-0.5 rounded-md leading-tight ${
                  ROLE_BADGE_STYLES[user?.role] || ROLE_BADGE_STYLES.member
                }`}
              >
                {user?.role || "member"}
              </span>
            </div>
            <ChevronDown size={15} className="text-slate-400 shrink-0" />
          </button>

          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50">
              <div className="px-4 py-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-800 truncate">
                  {user?.name || "Team Member"}
                </p>
                <p className="text-[10px] text-slate-400 truncate">
                  {user?.email || ""}
                </p>
              </div>
              <button
                onClick={() => {
                  setIsProfileOpen(false);
                  navigate(ROUTES.PROFILE);
                }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                My Profile
              </button>
              <button
                onClick={() => {
                  setIsProfileOpen(false);
                  navigate(ROUTES.SETTINGS);
                }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Settings
              </button>
              {(user?.role === "admin" || user?.role === "manager") && (
                <button
                  onClick={() => {
                    setIsProfileOpen(false);
                    navigate(ROUTES.ADMIN);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-semibold text-purple-700 hover:bg-purple-50 flex items-center justify-between"
                >
                  <span>
                    {user?.role === "admin"
                      ? "Admin Console"
                      : "Manager Console"}
                  </span>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-800">
                    {user?.role === "admin" ? "Root" : "Manager"}
                  </span>
                </button>
              )}
              <div className="border-t border-slate-100 pt-1 hover:pointer">
                <button
                  onClick={() => {
                    setIsProfileOpen(false);
                    logout();
                    navigate(ROUTES.LOGIN);
                  }}
                  className="w-full text-left px-4 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Navbar;
