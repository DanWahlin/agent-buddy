import type {CharacterState, DeviceNetwork, InstallProgress, WifiNetwork} from './protocol.js';
import {UsbTransport, type UsbDeviceChoice, type UsbDeviceSummary, type UsbPort} from './usb-transport.js';
import {WifiTransport} from './wifi-transport.js';
import type {WifiConfig} from './wifi-config.js';
import type {ConnectionMode} from './connection-mode.js';
import type {AgentBadgeActive, AgentBadgeIconDefinition} from './agent-badges.js';
import type {DeviceOrientation} from './orientation-settings.js';
import {
  characterAppearanceProtocol, type DeviceCharacterAppearance,
} from './character-appearance.js';

export interface CharacterInstallResult {
  character: string;
  transport: 'usb' | 'wifi';
}

// USB reports a press at once and Wi-Fi a little later, with the same count.
const samePressWithinMs = 10_000;

export class DeviceTransport {
  #desired: CharacterState = 'idle';
  #badgeIcons: readonly AgentBadgeIconDefinition[] = [];
  #activeBadges: readonly AgentBadgeActive[] = [];
  #usage: readonly string[] = [];
  #desiredAppearance: DeviceCharacterAppearance | null = null;
  #sendingAppearance = false;
  #installing = false;
  #mode: ConnectionMode = 'auto';
  #enabled = true;
  #lastPress: {presses: number; at: number} | null = null;
  readonly #missing: () => void;
  readonly #button: () => void;
  readonly #usb = new UsbTransport(() => this.#route(), presses => this.#pressed(presses));
  readonly #wifi = new WifiTransport(() => this.#route(), presses => this.#pressed(presses));

  // missingCharacter runs whenever a connected device reports that no pack is installed.
  // buttonPressed runs one time for each press of the device's BOOT button.
  constructor(missingCharacter: () => void = () => undefined, buttonPressed: () => void = () => undefined) {
    this.#missing = missingCharacter;
    this.#button = buttonPressed;
  }

  get state(): CharacterState {
    return this.#desired;
  }

  get connected(): boolean {
    return this.#usb.connected || this.#wifi.connected;
  }

  get transport(): 'usb' | 'wifi' | null {
    return this.#usb.connected ? 'usb' : this.#wifi.connected ? 'wifi' : null;
  }

  get address(): string | null {
    return this.#usb.connected ? this.#usb.path : this.#wifi.endpoint;
  }

  get character(): string | null {
    return this.#usb.connected ? this.#usb.character : this.#wifi.character;
  }

  get firmware(): string | null {
    return (this.#usb.connected ? this.#usb.firmware : null) ?? this.#wifi.firmware;
  }

  // The board the connected device's firmware is built for, or null when no device says.
  // Firmware without the USB BOARD line still names its board over Wi-Fi.
  get board(): string | null {
    if (!this.#usb.connected) return this.#wifi.board;
    const usb = this.#usb.board;
    if (usb !== null) return usb;
    return this.#wifi.connected && this.#usb.firmware !== null && this.#wifi.firmware === this.#usb.firmware
      ? this.#wifi.board : null;
  }

  // The hardware variant within the board, which only the USB BOARD line reports.
  get variant(): string | null {
    return this.#usb.connected ? this.#usb.variant : null;
  }

  // The connected device's MAC address: the USB serial number of its ESP32-S3, or the Wi-Fi device ID.
  get macAddress(): string | null {
    return this.#usb.connected ? macFromUsbSerial(this.#usb.serialNumber) : macFromDeviceId(this.#wifi.deviceId);
  }

  // The USB serial number of the connected device, when it is connected over USB.
  get usbSerialNumber(): string | null {
    return this.#usb.connected ? this.#usb.serialNumber : null;
  }

  get protocol(): number | null {
    return this.#usb.connected ? this.#usb.protocol : this.#wifi.protocol;
  }

  // Agent Buddy devices on USB to choose from, because using one of them would be a guess.
  get usbChoices(): UsbDeviceSummary[] {
    return this.#mode === 'wifi' || !this.#enabled ? [] : this.#usb.choices;
  }

  // Agent Buddy devices on USB that do not answer now: the chosen one, or one that answered before.
  get usbWaiting(): UsbPort[] {
    return this.#mode === 'wifi' || !this.#enabled ? [] : this.#usb.waiting;
  }

  // Other ESP32 ports that did not answer in the last scan that checked several ports.
  get usbSilentPorts(): UsbPort[] {
    return this.#mode === 'wifi' || !this.#enabled ? [] : this.#usb.silentPorts;
  }

  // Saves the choice for later scans without a scan now, for a device that is connected already.
  rememberUsbDevice(choice: UsbDeviceChoice): void {
    this.#usb.setChosenDevice(choice);
  }

  chooseUsbDevice(choice: UsbDeviceChoice): Promise<void> {
    if (this.#installing) throw new Error('Wait for the current installation to finish.');
    return this.#usb.chooseDevice(choice);
  }

  // Firmware updates go over Wi-Fi, to protocol 9 or later firmware, which reports its ID there.
  get firmwareOverWifi(): boolean {
    return this.#wifi.connected && this.#wifi.firmware !== null;
  }

  get adaptivePatchRam(): boolean {
    return this.#usb.connected ? this.#usb.adaptivePatchRam : this.#wifi.adaptivePatchRam;
  }

  // Wi-Fi discovery keeps checking in the background, so it's the live answer when it can reach the device.
  get network(): DeviceNetwork | null {
    return this.#wifi.network ?? this.#usb.network;
  }

  get orientation(): DeviceOrientation | null {
    return this.#usb.connected ? this.#usb.orientation : this.#wifi.orientation;
  }

  get appearance(): DeviceCharacterAppearance | null {
    return this.#usb.connected ? this.#usb.appearance : this.#wifi.appearance;
  }

  rememberCharacterAppearance(value: DeviceCharacterAppearance): void {
    this.#desiredAppearance = value;
    this.#route();
  }

  async setOrientationOffset(offsetDegrees: number): Promise<DeviceOrientation> {
    if (this.#installing) throw new Error('Wait for the current installation to finish.');
    if (!this.connected) throw new Error('Connect the Agent Companion first.');
    return this.#usb.connected ? this.#usb.setOrientationOffset(offsetDegrees)
      : this.#wifi.setOrientationOffset(offsetDegrees);
  }

  async setCharacterAppearance(value: DeviceCharacterAppearance):
      Promise<DeviceCharacterAppearance> {
    if (this.#installing) throw new Error('Wait for the current installation to finish.');
    if (!this.connected) throw new Error('Connect the Agent Companion first.');
    this.#desiredAppearance = value;
    return this.#usb.connected ? this.#usb.setCharacterAppearance(value)
      : this.#wifi.setCharacterAppearance(value);
  }

  get installing(): boolean {
    return this.#installing;
  }

  get mode(): ConnectionMode {
    return this.#mode;
  }

  // `chosen` is the saved choice among several USB devices that answer.
  async start(mode: ConnectionMode = 'auto', enabled = true, selectedPort: string | null = null,
              chosen: UsbDeviceChoice | null = null): Promise<void> {
    this.#enabled = enabled;
    this.#usb.setChosenDevice(chosen);
    await this.#usb.selectPort(selectedPort, true);
    await this.setMode(mode);
  }

  async setEnabled(enabled: boolean): Promise<void> {
    if (this.#installing) throw new Error('Wait for the installation to finish.');
    this.#enabled = enabled;
    if (enabled) await this.setMode(this.#mode);
    else await this.stop();
  }

  async setMode(mode: ConnectionMode): Promise<void> {
    if (this.#installing) throw new Error('Wait for the installation to finish.');
    this.#mode = mode;
    if (!this.#enabled) {
      await this.stop();
      return;
    }
    if (mode === 'usb') this.#wifi.stop();
    else await this.#wifi.start();
    await this.#usb.setEnabled(mode !== 'wifi');
    this.#route();
  }

  async stop(): Promise<void> {
    this.#wifi.stop();
    await this.#usb.stop();
  }

  setState(state: CharacterState): void {
    this.#desired = state;
    this.#route();
  }

  setAgentBadges(icons: readonly AgentBadgeIconDefinition[], active: readonly AgentBadgeActive[]): void {
    this.#badgeIcons = icons;
    this.#activeBadges = active;
    this.#route();
  }

  // The lines shown at the bottom of the screen; none hides them.
  setUsage(lines: readonly string[]): void {
    this.#usage = lines;
    this.#route();
  }

  async reloadWifi(): Promise<void> {
    await this.#wifi.reload();
    this.#route();
  }

  configureWifi(ssid: string, password: string): Promise<WifiConfig> {
    return this.#usb.configureWifi(ssid, password);
  }

  scanWifi(): Promise<WifiNetwork[]> {
    return this.#usb.scanWifi();
  }

  // USB is preferred; the device restarts after every attempt and reconnects automatically.
  async installCharacter(pack: Buffer, progress?: InstallProgress): Promise<CharacterInstallResult> {
    if (this.#installing) throw new Error('A character installation is already in progress.');
    const transport = this.transport;
    if (!transport) throw new Error('Connect the Agent Companion over USB or Wi-Fi first.');
    this.#installing = true;
    try {
      const character = transport === 'usb'
        ? await this.#usb.installCharacter(pack, progress)
        : await this.#wifi.installCharacter(pack, progress);
      return {character, transport};
    } finally {
      this.#installing = false;
    }
  }

  async installFirmware(image: Buffer, md5: string, progress?: InstallProgress,
                        waitingForButton?: () => void): Promise<void> {
    if (this.#installing) throw new Error('Wait for the current installation to finish.');
    if (!this.firmwareOverWifi)
      throw new Error('Firmware updates need the device on Wi-Fi with firmware protocol 9 or later. '
        + 'Over USB, run: bash tools/arduino.sh upload-code');
    this.#installing = true;
    // The device stops reading USB during the upload. USB commands would time out, and the port
    // would be opened again, which can reset the device in the middle of the update.
    const usb = this.#mode !== 'wifi';
    try {
      if (usb) await this.#usb.setEnabled(false);
      await this.#wifi.installFirmware(image, md5, progress, waitingForButton);
    } finally {
      if (usb) await this.#usb.setEnabled(true);
      this.#installing = false;
      this.#route();
    }
  }

  // An ESP32 on USB that does not answer as an Agent Companion: a new board, or other firmware.
  get usbUnanswered(): UsbPort | null {
    return this.#mode === 'wifi' ? null : this.#usb.unanswered;
  }

  // Looks for the device now over the links that the mode uses. `error` is why the USB device
  // on its port was not reached, when there is one.
  async detect(): Promise<{ports: UsbPort[]; error: string | null}> {
    if (!this.#enabled || this.#installing) return {ports: await this.#usb.ports(), error: null};
    const [usb] = await Promise.all([
      this.#mode === 'wifi' ? null : this.#usb.scanNow(),
      this.#mode === 'usb' || this.#usb.connected ? null : this.#wifi.scanNow(),
    ]);
    return usb ?? {ports: await this.#usb.ports(), error: null};
  }

  usbPorts(): Promise<UsbPort[]> {
    return this.#usb.ports();
  }

  selectUsbPort(path: string | null): Promise<void> {
    return this.#usb.selectPort(path);
  }

  findUsbPort(selected?: string | null): Promise<UsbPort | null> {
    return this.#usb.findPort(selected);
  }

  matchesUsbPort(port: UsbPort): boolean {
    return this.#usb.matches(port);
  }

  // Closes the USB port while `run` uses it (to install firmware), then opens it again.
  async withUsbReleased<T>(run: () => Promise<T>): Promise<T> {
    if (this.#installing) throw new Error('Wait for the current installation to finish.');
    this.#installing = true;
    try {
      await this.#usb.setEnabled(false);
      return await run();
    } finally {
      await this.#usb.setEnabled(this.#enabled && this.#mode !== 'wifi');
      this.#installing = false;
      this.#route();
    }
  }

  #pressed(presses: number): void {
    const now = Date.now();
    if (this.#lastPress?.presses === presses && now - this.#lastPress.at < samePressWithinMs) return;
    this.#lastPress = {presses, at: now};
    console.log(`[device] BOOT button pressed (${presses} since the device started)`);
    this.#button();
  }

  #route(): void {
    if (this.#installing || !this.#enabled) return;
    if (this.#usb.connected) {
      this.#wifi.setEnabled(false);
      this.#usb.setState(this.#desired);
      this.#usb.setAgentBadges(this.#badgeIcons, this.#activeBadges);
      this.#usb.setUsage(this.#usage);
    } else {
      this.#wifi.setEnabled(true);
      this.#wifi.setState(this.#desired);
      this.#wifi.setAgentBadges(this.#badgeIcons, this.#activeBadges);
      this.#wifi.setUsage(this.#usage);
    }
    this.#syncAppearance();
    if (this.connected && this.character === 'none') this.#missing();
  }

  #syncAppearance(): void {
    const desired = this.#desiredAppearance;
    if (!desired || this.#sendingAppearance || !this.connected
        || (this.protocol ?? 0) < characterAppearanceProtocol) return;
    const actual = this.appearance;
    if (actual?.palette === desired.palette && actual.accessory === desired.accessory) return;
    this.#sendingAppearance = true;
    const send = this.#usb.connected
      ? this.#usb.setCharacterAppearance(desired)
      : this.#wifi.setCharacterAppearance(desired);
    void send.catch(error => console.error(
      `[appearance] ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => { this.#sendingAppearance = false; });
  }
}

// The ESP32-S3's USB serial number is its MAC address; anything else is not shown as one.
export function macFromUsbSerial(serial: string | null): string | null {
  const hex = serial?.match(/^([0-9a-f]{2})[:_-]?([0-9a-f]{2})[:_-]?([0-9a-f]{2})[:_-]?([0-9a-f]{2})[:_-]?([0-9a-f]{2})[:_-]?([0-9a-f]{2})$/i);
  return hex ? hex.slice(1).join(':').toUpperCase() : null;
}

// The firmware's device ID is its 48-bit MAC address as a little-endian number in 16 hex digits.
export function macFromDeviceId(id: string | null): string | null {
  if (!id || !/^0000[0-9a-f]{12}$/i.test(id)) return null;
  const bytes = id.slice(4).match(/../g)!;
  return bytes.reverse().join(':').toUpperCase();
}
