const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const AUTOSAVE_FILE = path.join(app.getPath('userData'), 'autosave.json');

function createWindow() {
  Menu.setApplicationMenu(null);

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: 'Laserový editor — BeamZ Phoenix 3000',
    autoHideMenuBar: true,
    backgroundColor: '#020617',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('save-ild', async (_event, { defaultName, bytes }) => {
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Uložit ILDA soubor na SD kartu',
    defaultPath: defaultName || '001.ild',
    filters: [{ name: 'ILDA laserové soubory', extensions: ['ild'] }],
  });

  if (canceled || !filePath) {
    return { saved: false };
  }

  fs.writeFileSync(filePath, Buffer.from(bytes));
  return { saved: true, filePath };
});

ipcMain.handle('autosave-write', async (_event, jsonStr) => {
  fs.writeFileSync(AUTOSAVE_FILE, jsonStr, 'utf-8');
  return true;
});

ipcMain.handle('autosave-read', async () => {
  if (fs.existsSync(AUTOSAVE_FILE)) {
    return fs.readFileSync(AUTOSAVE_FILE, 'utf-8');
  }
  return null;
});
