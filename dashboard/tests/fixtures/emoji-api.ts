const animated = "<a:cloudy__test__emoji:123456789012345678>";
let panel = {
  panel_id: 1, name: "Team", channel_id: null, message_id: null,
  results_channel_id: null, embed_title: "Team " + animated,
  embed_description: "Bewirb dich " + animated, embed_color: 3447003,
  placeholder: "Kategorie wählen", deny_cooldown_enabled: false,
  deny_cooldown_days: 7,
  categories: [{
    category_id: 1, name: "Moderator", emoji: "", description: "Unser Team",
    questions: ["Warum?", "Wann?", "Wie?"], results_channel_id: null,
    accept_roles: [], staff_roles: [],
  }],
};
export const api = {
  getBotEmojis: (signal: AbortSignal) => fetch("/catalog", { signal }).then(async (r) => {
    if (!r.ok) throw new Error("Catalog temporarily unavailable");
    return r.json();
  }),
  getApplicationPanels: async () => ({ panels: [panel] }),
  getChannels: async () => [], getRoles: async () => [],
  updateApplicationPanel: async (_guild: string, _id: number, data: any) => {
    panel = { ...panel, ...data };
    (window as any).applicationPanelSaved = data;
  },
  saveApplicationCategory: async (_guild: string, _id: number, data: any) => {
    panel = { ...panel, categories: [data] };
    (window as any).applicationCategorySaved = data;
  },
};
