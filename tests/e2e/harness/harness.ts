import { MemoryStorage, SeededRandom } from '@qrew/core/testing';
import type { DeviceLink } from './device-link.ts';
import type { DeviceSetup, DeviceState, HarnessApi } from './harness-api.ts';

const FRAME_SIZES = { phone: [360, 640], desktop: [1280, 800] } as const;
const size = new URLSearchParams(location.search).get('size') === 'desktop' ? 'desktop' : 'phone';

interface Device {
  setup: DeviceSetup;
  readonly random: SeededRandom;
  /** In this page, so that a reload of the device's frame finds its record. */
  readonly storage: MemoryStorage;
  readonly frame: HTMLIFrameElement;
  inspect?: () => DeviceState;
  /** Called when the device's frame registers, once after a reload. */
  registered?: () => void;
}

// The fakes live in this page so that every device shares them (strategy, End-to-end harness).
const devices = new Map<string, Device>();

function device(name: string): Device {
  const found = devices.get(name);
  if (found === undefined) throw new Error(`No device named ${name}`);
  return found;
}

window.qrewDevices = {
  setup: (name) => device(name).setup,
  ports: (name) => ({ random: device(name).random, storage: device(name).storage }),
  register: (name, inspect) => {
    const found = device(name);
    found.inspect = inspect;
    found.registered?.();
    delete found.registered;
  },
} satisfies DeviceLink;

window.qrewHarness = {
  addDevice(name, setup) {
    const [width, height] = FRAME_SIZES[size];
    const frame = document.createElement('iframe');
    frame.name = name;
    frame.title = name;
    frame.width = String(width);
    frame.height = String(height);
    frame.src = `device.html?name=${encodeURIComponent(name)}`;
    devices.set(name, {
      setup,
      random: new SeededRandom(devices.size + 1),
      storage: new MemoryStorage(),
      frame,
    });
    document.body.append(frame);
  },
  setApp(name, setup) {
    const found = device(name);
    found.setup = setup;
    return new Promise((resolve) => {
      found.registered = resolve;
      found.frame.contentWindow?.location.reload();
    });
  },
  state: (name) => device(name).inspect?.() ?? { participants: [] },
} satisfies HarnessApi;
