import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { openDb, closeDb } from './db/core';
import { loadConfig } from './config';
import './ipc'; // registers all ipcMain handlers as a side effect

let win: BrowserWindow | null = null;

function createWindow(): void {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
    },
  });
  win.loadFile(join(__dirname, 'index.html'));
}

async function start(): Promise<void> {
  const cfg = await loadConfig();
  openDb(cfg.dbPath);
  createWindow();
  if (cfg.checkForUpdates) {
    const { checkForUpdates } = await import('./updater');
    void checkForUpdates();
  }
}

app.whenReady().then(start);

app.on('window-all-closed', () => {
  closeDb();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
