const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

function getAutosaveFile() {
  return path.join(app.getPath('userData'), 'autosave.json');
}

function createWindow() {
  Menu.setApplicationMenu(null);

  const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: 'Laserový editor — BeamZ Phoenix 3000',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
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

ipcMain.handle('save-ild', async (event, { defaultName, bytes }) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const dialogOptions = {
    title: 'Uložit ILDA soubor na SD kartu',
    defaultPath: defaultName || '001.ild',
    filters: [{ name: 'ILDA laserové soubory', extensions: ['ild'] }],
  };
  const { canceled, filePath } = win
    ? await dialog.showSaveDialog(win, dialogOptions)
    : await dialog.showSaveDialog(dialogOptions);

  if (canceled || !filePath) {
    return { saved: false };
  }

  fs.writeFileSync(filePath, Buffer.from(bytes));
  return { saved: true, filePath };
});

ipcMain.handle('autosave-write', async (_event, jsonStr) => {
  const autosaveFile = getAutosaveFile();
  fs.mkdirSync(path.dirname(autosaveFile), { recursive: true });
  fs.writeFileSync(autosaveFile, jsonStr, 'utf-8');
  return true;
});

ipcMain.handle('autosave-read', async () => {
  const autosaveFile = getAutosaveFile();
  if (fs.existsSync(autosaveFile)) {
    return fs.readFileSync(autosaveFile, 'utf-8');
  }
  return null;
});
