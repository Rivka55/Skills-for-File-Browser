import { ipcMain } from 'electron';
import { SKILLS_STORE } from './skills';

/**
 * Registers IPC handlers related to Agent Skills.
 * Called once from the Electron main process during startup.
 */
export function registerSkillHandlers(): void {
  ipcMain.handle('skill:list', () => SKILLS_STORE.getList());
}
