import { useState } from "react";
import { GraduationCap, BookOpen, Users, Sparkles, ArrowLeft, Sun, Moon } from "lucide-react";
import { useTheme } from "../../lib/ThemeContext";
import { useThemeTransition } from "../../lib/useThemeTransition";

type UserRole = "student" | "teacher" | "parent" | "other";

interface RoleSelectionScreenProps {
  onSelectRole: (role: UserRole) => void;
  onBack: () => void;
}

const roles: { id: UserRole; label: string; description: string; icon: typeof GraduationCap }[] = [
  {
    id: "student",
    label: "Student",
    description: "Access your study workspace, tasks, and AI tools",
    icon: GraduationCap,
  },
  {
    id: "teacher",
    label: "Teacher",
    description: "Manage coursework, assignments, and track progress",
    icon: BookOpen,
  },
  {
    id: "parent",
    label: "Parent",
    description: "Monitor your child's progress, reports, and activity",
    icon: Users,
  },
  {
    id: "other",
    label: "Other",
    description: "Explore Dream-It as a general productivity platform",
    icon: Sparkles,
  },
];

export default function RoleSelectionScreen({ onSelectRole, onBack }: RoleSelectionScreenProps) {
  const [hoveredRole, setHoveredRole] = useState<UserRole | null>(null);
  const { themeConfig, setTheme } = useTheme();
  const isLight = !themeConfig.isDark;
  const triggerTransition = useThemeTransition();

  return (
    <main
      className={`dreamit-dash relative min-h-screen flex flex-col items-center justify-center p-4 sm:p-6 pt-24 pb-12 font-[DM_Sans] overflow-hidden ${themeConfig.cssClass}`}
      style={{
        backgroundColor: isLight ? "#ffffff" : "#000000",
        color: isLight ? "#090d16" : "#eef0f5",
      }}
    >
      {/* Subtle Cobalt Eclipse Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-65"
        style={{
          background: isLight
            ? "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(59, 130, 246, 0.14) 0%, transparent 72%)"
            : "radial-gradient(ellipse 70% 60% at 50% 0%, rgba(37, 99, 235, 0.24) 0%, transparent 72%)",
        }}
      />

      {/* Floating Liquid Glass Top Bar */}
      <header className="fixed top-3 inset-x-4 z-30 mx-auto max-w-4xl pointer-events-none">
        <div
          className={`pointer-events-auto h-13 px-3 sm:px-4 rounded-full flex items-center justify-between gap-3 ${
            isLight ? "liquid-glass-bar-light" : "liquid-glass-bar"
          }`}
        >
          <button
            type="button"
            onClick={onBack}
            className={`h-8 px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isLight
                ? "text-[#475569] hover:text-[#090d16] hover:bg-slate-900/5"
                : "text-[#c4cad8] hover:text-white hover:bg-white/10"
            }`}
          >
            <ArrowLeft size={14} strokeWidth={1.75} />
            <span>Back</span>
          </button>

          <span className={`text-xs font-mono tracking-[0.22em] uppercase font-medium ${isLight ? "text-[#090d16]" : "text-[#eef0f5]"}`}>
            DREAM · IT
          </span>

          <button
            type="button"
            onClick={(e) => triggerTransition(e, () => setTheme(isLight ? "mono-dark" : "mono-light"))}
            aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
            className={`h-8 w-8 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
              isLight
                ? "text-[#475569] hover:text-[#090d16] hover:bg-slate-900/5"
                : "text-[#c4cad8] hover:text-white hover:bg-white/10"
            }`}
          >
            {isLight ? <Moon size={15} strokeWidth={1.75} /> : <Sun size={15} strokeWidth={1.75} />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-8">
        {/* Header */}
        <div className="text-center space-y-2.5">
          <p className={`text-xs font-mono ${isLight ? "text-[#64748b]" : "text-[#7a8296]"}`}>
            Workspace setup
          </p>
          <h1
            className={`text-2xl sm:text-3xl font-medium tracking-[-0.02em] ${
              isLight ? "text-[#090d16]" : "text-[#eef0f5]"
            }`}
          >
            How would you like to use Dream It?
          </h1>
          <p className={`text-sm ${isLight ? "text-[#475569]" : "text-[#a3a9b8]"}`}>
            Select your role to launch the right workspace.
          </p>
        </div>

        {/* Liquid Glass Role Cards Grid */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
          {roles.map((role) => {
            const Icon = role.icon;
            const isHovered = hoveredRole === role.id;
            const isParent = role.id === "parent";

            return (
              <button
                key={role.id}
                type="button"
                onClick={() => onSelectRole(role.id)}
                onMouseEnter={() => setHoveredRole(role.id)}
                onMouseLeave={() => setHoveredRole(null)}
                className={`group relative flex flex-col items-center gap-3 rounded-2xl p-6 transition-all duration-200 text-center cursor-pointer ${
                  isLight ? "liquid-glass-surface-light" : "liquid-glass-surface"
                } ${isHovered ? "-translate-y-1" : "translate-y-0"}`}
              >
                {/* Parent Badge */}
                {isParent && (
                  <span
                    className={`absolute top-3.5 right-3.5 text-[10px] font-mono px-2.5 py-0.5 rounded-full ${
                      isLight
                        ? "bg-blue-500/10 text-[#2563eb] border border-blue-500/20"
                        : "bg-blue-500/15 text-[#60a5fa] border border-blue-400/20"
                    }`}
                  >
                    Monitoring
                  </span>
                )}

                {/* Icon */}
                <div
                  className={`grid size-12 place-items-center rounded-xl transition-all duration-200 ${
                    isHovered
                      ? isLight
                        ? "bg-[#090d16] text-white"
                        : "bg-[#eef0f5] text-[#05070c]"
                      : isLight
                        ? "bg-slate-900/[0.06] text-[#2563eb]"
                        : "bg-white/[0.06] text-[#60a5fa]"
                  }`}
                >
                  <Icon size={22} strokeWidth={1.75} />
                </div>

                {/* Label */}
                <span
                  className={`text-base font-medium ${
                    isLight ? "text-[#090d16]" : "text-[#eef0f5]"
                  }`}
                >
                  {role.label}
                </span>

                {/* Description */}
                <span
                  className={`text-xs leading-relaxed ${
                    isLight ? "text-[#475569]" : "text-[#a3a9b8]"
                  }`}
                >
                  {role.description}
                </span>
              </button>
            );
          })}
        </div>
      </div>

    </main>
  );
}
