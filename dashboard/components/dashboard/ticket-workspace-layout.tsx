"use client";

import { createContext, useContext, useState } from "react";
import { ChevronDown, ChevronRight, FolderOpen, Plus, Search, Ticket } from "lucide-react";
import styles from "./ticket-workspace.module.css";
import { AnimatedCollapse } from "@/components/ui/animated-collapse";

export const TicketSectionContext = createContext({
  expanded: {} as Record<string, boolean>,
  toggle: (_id: string) => { },
});

export function TicketSettingsGroup({ id, title, summary, children }: {
  id: string; title: string; summary: React.ReactNode; children: React.ReactNode;
}) {
  const { expanded, toggle } = useContext(TicketSectionContext);
  const open = !!expanded[id];
  return <section id={`ticket-settings-${id}`} className={styles.group} data-open={open}>
    <h3>
      <button type="button" className={styles.groupHeading} aria-expanded={open}
        aria-controls={`ticket-settings-${id}-body`} onClick={() => toggle(id)}>
        <span><span className={styles.groupTitle}>{title}</span><span className={styles.groupSummary}>{summary}</span></span>
        <ChevronDown size={18} className={open ? styles.chevronOpen : ""} />
      </button>
    </h3>
    <AnimatedCollapse open={open} id={`ticket-settings-${id}-body`}><div className={styles.groupBody}>{children}</div></AnimatedCollapse>
  </section>;
}

export function TicketWorkspaceNavigation({ panels, selectedPanel, selectedCategory, disabled, onSelect, onCreate }: {
  panels: any[]; selectedPanel: number | undefined; selectedCategory: number | undefined;
  disabled: boolean; onSelect: (panel: any, category?: any) => Promise<boolean>; onCreate: () => void;
}) {
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const search = query.trim().toLocaleLowerCase();
  const matches = panels.filter(panel => panel.name.toLocaleLowerCase().includes(search) ||
    panel.categories.some((category: any) => category.name.toLocaleLowerCase().includes(search)));
  const select = async (panel: any, category?: any) => { if (await onSelect(panel, category)) setMobileOpen(false); };
  return <aside className={`${styles.sidebar} cloudtix-workspace-card`}>
    <button type="button" className={styles.mobileMenu} aria-expanded={mobileOpen} aria-controls="ticket-panel-navigation"
      onClick={() => setMobileOpen(value => !value)}><FolderOpen size={18} />Panels und Kategorien<ChevronDown size={16} /></button>
    <div id="ticket-panel-navigation" className={styles.sidebarContent} data-expanded={mobileOpen}>
      <div className={styles.sidebarTitle}><span>Deine Ticket-Panels</span><span>{panels.length}</span></div>
      <label className={styles.search}><Search size={16} /><input aria-label="Panels und Kategorien suchen" placeholder="Panels und Kategorien suchen"
        value={query} onChange={event => setQuery(event.target.value)} /></label>
      <nav aria-label="Panels und Kategorien" className={styles.tree}>
        {matches.map(panel => <div key={panel.panel_id} className={styles.treePanel}>
          <button type="button" disabled={disabled} className={styles.panelLink}
            aria-current={selectedPanel === panel.panel_id && !selectedCategory ? "page" : undefined}
            onClick={() => select(panel)}><Ticket size={16} /><span data-no-translate>{panel.name}</span><span className={styles.count}>{panel.categories.length}</span></button>
          <div className={styles.categoryTree}>
            {panel.categories.filter((category: any) => panel.name.toLocaleLowerCase().includes(search) || category.name.toLocaleLowerCase().includes(search)).map((category: any) => <button
              type="button" key={category.category_id} disabled={disabled} className={styles.categoryLink}
              aria-current={selectedPanel === panel.panel_id && selectedCategory === category.category_id ? "page" : undefined}
              onClick={() => select(panel, category)}><span className={styles.dot} data-active={category.settings?.active ?? panel.settings?.active ?? true} /><span data-no-translate>{category.name}</span><ChevronRight size={13} /></button>)}
          </div>
        </div>)}
        {!matches.length && <p className={styles.emptySearch}>{panels.length ? "Keine passenden Panels oder Kategorien." : "Noch kein Panel vorhanden."}</p>}
      </nav>
      <button type="button" disabled={disabled} onClick={onCreate} className={styles.createPanel}><Plus size={16} />Neues Panel</button>
    </div>
  </aside>;
}
