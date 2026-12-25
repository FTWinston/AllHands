import koffi from 'koffi';
import type { DisplayMode } from './displayModes';
import type { Displays } from './ResolutionSetting';

// Electron can only read a display's resolution, so this asks Windows itself.
const user32 = koffi.load('user32.dll');

const displaySettings = koffi.struct('DEVMODEW', {
    dmDeviceName: koffi.array('char16', 32),
    dmSpecVersion: 'uint16',
    dmDriverVersion: 'uint16',
    dmSize: 'uint16',
    dmDriverExtra: 'uint16',
    dmFields: 'uint32',
    dmPositionX: 'int32',
    dmPositionY: 'int32',
    dmDisplayOrientation: 'uint32',
    dmDisplayFixedOutput: 'uint32',
    dmColor: 'int16',
    dmDuplex: 'int16',
    dmYResolution: 'int16',
    dmTTOption: 'int16',
    dmCollate: 'int16',
    dmFormName: koffi.array('char16', 32),
    dmLogPixels: 'uint16',
    dmBitsPerPel: 'uint32',
    dmPelsWidth: 'uint32',
    dmPelsHeight: 'uint32',
    dmDisplayFlags: 'uint32',
    dmDisplayFrequency: 'uint32',
    dmICMMethod: 'uint32',
    dmICMIntent: 'uint32',
    dmMediaType: 'uint32',
    dmDitherType: 'uint32',
    dmReserved1: 'uint32',
    dmReserved2: 'uint32',
    dmPanningWidth: 'uint32',
    dmPanningHeight: 'uint32',
});

const monitorInfo = koffi.struct('MONITORINFOEXW', {
    cbSize: 'uint32',
    rcMonitor: koffi.array('int32', 4),
    rcWork: koffi.array('int32', 4),
    dwFlags: 'uint32',
    szDevice: koffi.array('char16', 32),
});

const enumDisplaySettings = user32.func('bool __stdcall EnumDisplaySettingsW(const char16_t *name, uint32 mode, _Inout_ DEVMODEW *settings)');
const changeDisplaySettings = user32.func('int32 __stdcall ChangeDisplaySettingsExW(const char16_t *name, DEVMODEW *settings, uintptr_t window, uint32 flags, uintptr_t parameter)');
const monitorFromWindow = user32.func('uintptr_t __stdcall MonitorFromWindow(uintptr_t window, uint32 flags)');
const getMonitorInfo = user32.func('bool __stdcall GetMonitorInfoW(uintptr_t monitor, _Inout_ MONITORINFOEXW *info)');

/** Asks for the settings that are saved for the desktop, whatever the display is using now. */
const savedSettings = 0xFFFFFFFE; // ENUM_REGISTRY_SETTINGS
const nearestMonitor = 2; // MONITOR_DEFAULTTONEAREST
const interlaced = 2; // DM_INTERLACED
const widthHeightAndFrequency = 0x80000 | 0x100000 | 0x400000; // DM_PELSWIDTH, DM_PELSHEIGHT and DM_DISPLAYFREQUENCY
/** Has Windows change the display without saving that, so that the desktop's own settings are still there to go back to, including if the game crashes. */
const temporarily = 4; // CDS_FULLSCREEN
const succeeded = 0; // DISP_CHANGE_SUCCESSFUL

type DisplaySettings = { dmPelsWidth: number; dmPelsHeight: number; dmDisplayFrequency: number; dmBitsPerPel: number; dmDisplayFlags: number };

function readSettings(display: string, mode: number): DisplaySettings | null {
    const settings = { dmSize: koffi.sizeof(displaySettings) };
    return enumDisplaySettings(display, mode, settings) ? settings as unknown as DisplaySettings : null;
}

const toMode = (settings: DisplaySettings): DisplayMode => ({ width: settings.dmPelsWidth, height: settings.dmPelsHeight, refreshRate: settings.dmDisplayFrequency });

/** The displays, as Windows has them. Each is known by its device's name, such as "\\.\DISPLAY1". */
export const windowsDisplays: Displays = {
    getDisplay: (window) => {
        const info = { cbSize: koffi.sizeof(monitorInfo), szDevice: '' };
        const monitor = monitorFromWindow(window.getNativeWindowHandle().readBigUInt64LE(), nearestMonitor);
        if (!getMonitorInfo(monitor, info)) {
            throw new Error('Windows couldn\'t say which display the window is on');
        }
        return info.szDevice;
    },

    getDesktopMode: (display) => {
        const settings = readSettings(display, savedSettings);
        if (!settings) {
            throw new Error(`Windows has no settings saved for ${display}`);
        }
        return toMode(settings);
    },

    getModes: (display) => {
        const modes: DisplayMode[] = [];
        for (let index = 0, settings; (settings = readSettings(display, index)); index++) {
            if (settings.dmBitsPerPel === 32 && !(settings.dmDisplayFlags & interlaced)) {
                modes.push(toMode(settings));
            }
        }
        return modes;
    },

    setMode: (display, mode) => {
        // With no settings, it goes back to those that are saved.
        const settings = mode && {
            dmSize: koffi.sizeof(displaySettings),
            dmFields: widthHeightAndFrequency,
            dmPelsWidth: mode.width,
            dmPelsHeight: mode.height,
            dmDisplayFrequency: mode.refreshRate,
        };
        return changeDisplaySettings(display, settings, 0, mode ? temporarily : 0, 0) === succeeded;
    },
};
