import { DEFAULT_STATE } from './demo-data.js';

const STORAGE_KEY = 'vectra_data_viz_state_v1';

export function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

export function loadWorkspace() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.flows) || !Array.isArray(parsed.benchmarks) || !Array.isArray(parsed.projects) || !Array.isArray(parsed.channels)) {
      return cloneDefault();
    }
    return Object.assign(cloneDefault(), parsed);
  } catch (err) {
    return cloneDefault();
  }
}

export function saveWorkspace(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    // Safe fallback if storage quota exceeded or blocked
  }
}
