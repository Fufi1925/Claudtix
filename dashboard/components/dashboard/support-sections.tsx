import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Headphones,
  Layers,
  Star,
  Users,
} from "lucide-react";
import type { WorkspaceNavigationGroup as Group } from "./workspace-navigation";
import "./support-sections.css";

const categories = [
  {
    icon: Layers,
    de: "Server & Werkzeuge",
    en: "Server & tools",
    names: ["Server", "Statistik & Logs", "Werkzeuge", "Vorlagen"],
  },
  {
    icon: Users,
    de: "Personen & Sicherheit",
    en: "People & safety",
    names: [
      "Mitglieder",
      "Rollen",
      "Team",
      "Sicherheit",
      "Moderation",
      "Support",
    ],
  },
  {
    icon: Star,
    de: "Community",
    en: "Community",
    names: ["Community", "Nachrichten"],
  },
  {
    icon: Headphones,
    de: "Apps & Voice",
    en: "Apps & voice",
    names: ["Befehle & KI", "Roblox & RP", "Voice & Musik"],
  },
];

export function SupportSections({
  sections,
  activeGroup,
  label,
  text,
  renderLinks,
  expandSidebar,
}: {
  sections: Group[];
  activeGroup?: string;
  label: (name: string) => string;
  text: (de: string, en: string) => string;
  renderLinks: (group: Group) => React.ReactNode;
  expandSidebar: () => void;
}) {
  const groups = categories.map((category) => ({
    ...category,
    entries: category.names.flatMap((name) =>
      sections.filter((section) => section.name === name),
    ),
  }));
  // Keep new sections reachable before a category has been assigned.
  groups[0].entries.push(
    ...sections.filter(
      (section) => !categories.some((c) => c.names.includes(section.name)),
    ),
  );
  const initial = groups.findIndex((g) =>
    g.entries.some((s) => s.name === activeGroup),
  );
  const [category, setCategory] = useState(initial);
  const [section, setSection] = useState(activeGroup);
  const [layout, setLayout] = useState("desktop");
  useEffect(() => {
    const phone = matchMedia("(max-width: 639px)");
    const desktop = matchMedia("(min-width: 1024px)");
    const update = () =>
      setLayout(
        desktop.matches ? "desktop" : phone.matches ? "phone" : "tablet",
      );
    update();
    phone.addEventListener("change", update);
    desktop.addEventListener("change", update);
    return () => {
      phone.removeEventListener("change", update);
      desktop.removeEventListener("change", update);
    };
  }, []);
  const phone = layout === "phone";
  const tablet = layout === "tablet";
  function change(index: number) {
    expandSidebar();
    setCategory(index);
    if (phone)
      requestAnimationFrame(() => {
        const target = document.getElementById(
          index < 0 ? "support-category-" + category : "support-back",
        );
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "nearest" });
      });
  }
  return (
    <div
      className={"support-sections " + layout}
      key={phone ? category : layout}
    >
      {phone && category >= 0 && (
        <button id="support-back" type="button" onClick={() => change(-1)}>
          <ArrowLeft size={18} />
          {text("Alle Bereiche", "All sections")}
        </button>
      )}
      {groups.map(({ de, en, icon: Icon, entries }, i) => {
        if (!entries.length || (phone && category >= 0 && category !== i))
          return null;
        const open = tablet || category === i;
        const title = text(de, en);
        return (
          <section key={en}>
            {tablet || (phone && open) ? (
              <h3>{title}</h3>
            ) : (
              <button
                type="button"
                id={"support-category-" + i}
                title={title}
                aria-label={title}
                aria-expanded={open}
                aria-controls={"support-list-" + i}
                onClick={() => change(open ? -1 : i)}
              >
                <Icon size={18} />
                <span>{title}</span>
                <ChevronRight size={16} />
              </button>
            )}
            <div
              className="support-fold"
              id={"support-list-" + i}
              inert={!open}
            >
              <div>
                {entries.map((item) => {
                  const expanded = item.name === section;
                  const id = "support-links-" + sections.indexOf(item);
                  const EntryIcon = item.icon || Icon;
                  return (
                    <div key={item.name} className="support-entry">
                      <button
                        type="button"
                        data-cloudy-nav-group
                        aria-expanded={expanded}
                        aria-controls={id}
                        data-current={activeGroup === item.name}
                        onClick={() =>
                          setSection(expanded ? undefined : item.name)
                        }
                      >
                        <EntryIcon size={17} />
                        <span data-no-translate>{label(item.name)}</span>
                        <ChevronRight size={15} />
                      </button>
                      <div id={id} className="support-fold" inert={!expanded}>
                        <div>{renderLinks(item)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
